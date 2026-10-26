/**
 * Logging in: email and password (or the break-glass password alone), behind the rate limit. With
 * two-factor on, a matching password only opens the second step: a short lived login challenge
 * whose token goes into its own cookie, and the session starts once the code matches too.
 */
import { breakGlassCookie, isBreakGlassOpen, isBreakGlassPassword } from "./break-glass.ts";
import type { TeamDeps } from "./deps.ts";
import { dummyHash, verifyPassword } from "./password.ts";
import { LOGIN_CODE_MINUTES, LOGIN_SETUP_MINUTES } from "./policy.ts";
import { attemptSucceeded, beginAttempt, beginCodeAttempt, clearCodeFailures, type LoginKeys, passwordStepPassed } from "./rate-limit.ts";
import type { TeamMember } from "./schema.ts";
import { startSession } from "./session.ts";
import { hashToken, isSecretToken, newSecretToken } from "./tokens.ts";
import { checkSecondFactor, hasTwoFactor, type SecondFactor } from "./two-factor.ts";
import { isTwoFactorRequiredFor } from "./two-factor-rule.ts";
import { notifyMember } from "./security-notice.ts";

const MINUTE_MS = 60_000;
export const LOGIN_CODE_MS = LOGIN_CODE_MINUTES * MINUTE_MS;
export const LOGIN_SETUP_MS = LOGIN_SETUP_MINUTES * MINUTE_MS;

/** What follows a matching password: the code from the app, or (two-factor required, not set up) setting it up first. */
export type SecondStep = "code" | "setup";

export interface LoginInput {
  /** Trimmed and lower case. Null: the break-glass login with REVIEWER_PASSWORD. */
  readonly email: string | null;
  readonly password: string;
  /** The client's address, for the rate limit. */
  readonly address: string;
}

export type LoginOutcome =
  | { readonly ok: true; readonly cookie: string }
  | { readonly ok: false; readonly reason: "failed" | "rate-limited" }
  /** The password matched and a second step follows: the challenge token for it. */
  | { readonly ok: false; readonly reason: "code-needed"; readonly challenge: string; readonly step: SecondStep };

type MemberResult = { readonly kind: "session"; readonly cookie: string } | { readonly kind: "code"; readonly challenge: string; readonly step: SecondStep };

/** The step a member's login needs after the password; null: none, log them in. */
export async function secondStepOf(deps: TeamDeps, member: TeamMember): Promise<SecondStep | null> {
  if (await hasTwoFactor(deps, member.id)) return "code";
  return (await isTwoFactorRequiredFor(deps, member)) ? "setup" : null;
}

/** Opens the second step for a member whose password matched; the token goes into the challenge cookie. */
export async function startLoginChallenge(deps: TeamDeps, member: TeamMember, step: SecondStep = "code"): Promise<string> {
  const token = newSecretToken();
  const now = deps.now();
  await deps.store.challenges.removeExpired(now);
  const lifetime = step === "setup" ? LOGIN_SETUP_MS : LOGIN_CODE_MS;
  await deps.store.challenges.insert({ tokenHash: hashToken(token), memberId: member.id, createdAt: now.toISOString(), expiresAt: new Date(now.getTime() + lifetime).toISOString() });
  return token;
}

export async function finishLogin(deps: TeamDeps, member: TeamMember): Promise<string> {
  await deps.store.members.update(member.id, { lastLoginAt: deps.now().toISOString() });
  return startSession(deps, member);
}

/** Unknown emails are checked against a dummy hash, so they take as long as a wrong password. */
async function memberLogin(deps: TeamDeps, email: string, password: string): Promise<MemberResult | null> {
  const member = await deps.store.members.findByEmail(email);
  const isMatch = await verifyPassword(password, member?.passwordHash ?? (await dummyHash(deps.passwordParams)));
  if (member === null || member.passwordHash === null || !isMatch) return null;
  const step = await secondStepOf(deps, member);
  if (step !== null) return { kind: "code", challenge: await startLoginChallenge(deps, member, step), step };
  return { kind: "session", cookie: await finishLogin(deps, member) };
}

async function breakGlassLogin(deps: TeamDeps, password: string): Promise<MemberResult | null> {
  const shared = deps.breakGlassPassword;
  if (shared === undefined || !isBreakGlassPassword(password, shared)) return null;
  return (await isBreakGlassOpen(deps)) ? { kind: "session", cookie: breakGlassCookie(shared, deps.now()) } : null;
}

/**
 * Email and password (or the break-glass password alone), behind the rate limit (the try is recorded
 * before the check). A matching password with a second step keeps the account's try counted: the count
 * starts over only once the code matches too, so the code step cannot be guessed at by logging in again.
 */
export async function logIn(deps: TeamDeps, input: LoginInput): Promise<LoginOutcome> {
  const attempt = await beginAttempt(deps, { email: input.email, address: input.address });
  if (attempt === null) return { ok: false, reason: "rate-limited" };
  const result = input.email === null ? await breakGlassLogin(deps, input.password) : await memberLogin(deps, input.email, input.password);
  if (result === null) return { ok: false, reason: "failed" };
  if (result.kind === "code") {
    await passwordStepPassed(deps, attempt);
    return { ok: false, reason: "code-needed", challenge: result.challenge, step: result.step };
  }
  await attemptSucceeded(deps, attempt);
  return { ok: true, cookie: result.cookie };
}

export interface CodeInput {
  /** The challenge cookie's value. */
  readonly challenge: string;
  readonly code: string;
  readonly address: string;
}

export type CodeOutcome =
  | { readonly ok: true; readonly cookie: string; readonly factor: SecondFactor }
  | { readonly ok: false; readonly reason: "expired" | "wrong-code" | "rate-limited" | "code-locked" | "setup-needed" };

/** The code step: the challenge must be live, the code must match (a wrong one counts as a failed login), then the session starts. */
export async function logInWithCode(deps: TeamDeps, input: CodeInput): Promise<CodeOutcome> {
  if (!isSecretToken(input.challenge)) return { ok: false, reason: "expired" };
  const tokenHash = hashToken(input.challenge);
  const challenge = await deps.store.challenges.find(tokenHash);
  if (challenge === null || new Date(challenge.expiresAt) <= deps.now()) return { ok: false, reason: "expired" };
  const member = await deps.store.members.findById(challenge.memberId);
  if (member === null || member.passwordHash === null) return { ok: false, reason: "expired" };
  if (!(await hasTwoFactor(deps, member.id))) return { ok: false, reason: "setup-needed" };
  const keys: LoginKeys = { email: member.email, address: input.address };
  const attempt = await beginAttempt(deps, keys);
  if (attempt === null) return { ok: false, reason: "rate-limited" };
  if (!(await beginCodeAttempt(deps, member.id))) return { ok: false, reason: "code-locked" };
  const factor = await checkSecondFactor(deps, member.id, input.code, tokenHash);
  if (factor === null) return { ok: false, reason: "wrong-code" };
  if ((await deps.store.challenges.consume(tokenHash, deps.now())) === null) return { ok: false, reason: "expired" };
  await Promise.all([attemptSucceeded(deps, attempt), clearCodeFailures(deps, member.id)]);
  if (factor === "recovery-code") await notifyMember(deps, member, "recovery-code-used");
  return { ok: true, cookie: await finishLogin(deps, member), factor };
}

/** "Start over" on the code step. */
export async function endLoginChallenge(deps: TeamDeps, challenge: string | undefined): Promise<void> {
  if (challenge !== undefined && isSecretToken(challenge)) await deps.store.challenges.consume(hashToken(challenge), deps.now());
}


/** The live challenge's member and step: what the login page shows after the password (null: start over). */
export async function liveChallengeOf(deps: TeamDeps, challenge: string | undefined): Promise<{ readonly member: TeamMember; readonly step: SecondStep } | null> {
  if (challenge === undefined || !isSecretToken(challenge)) return null;
  const found = await deps.store.challenges.find(hashToken(challenge));
  if (found === null || new Date(found.expiresAt) <= deps.now()) return null;
  const member = await deps.store.members.findById(found.memberId);
  if (member === null || member.passwordHash === null) return null;
  const step = await secondStepOf(deps, member);
  return step === null ? null : { member, step };
}
