/**
 * Logging in: email and password (or the break-glass password alone), behind the rate limit. With
 * two-factor on, a matching password only opens the second step: a short lived login challenge
 * whose token goes into its own cookie, and the session starts once the code matches too.
 */
import { breakGlassCookie, isBreakGlassOpen, isBreakGlassPassword } from "./break-glass.ts";
import type { TeamDeps } from "./deps.ts";
import { dummyHash, verifyPassword } from "./password.ts";
import { LOGIN_CODE_MINUTES } from "./policy.ts";
import { clearAccountFailures, clearCodeFailures, isCodeLocked, isRateLimited, type LoginKeys, recordCodeFailure, recordFailure } from "./rate-limit.ts";
import type { TeamMember } from "./schema.ts";
import { startSession } from "./session.ts";
import { hashToken, isSecretToken, newSecretToken } from "./tokens.ts";
import { checkSecondFactor, hasTwoFactor, type SecondFactor } from "./two-factor.ts";

const MINUTE_MS = 60_000;
export const LOGIN_CODE_MS = LOGIN_CODE_MINUTES * MINUTE_MS;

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
  /** The password matched and two-factor is on: the challenge token for the code step. */
  | { readonly ok: false; readonly reason: "code-needed"; readonly challenge: string };

type MemberResult = { readonly kind: "session"; readonly cookie: string } | { readonly kind: "code"; readonly challenge: string };

/** Opens the code step for a member whose password matched; the token goes into the challenge cookie. */
export async function startLoginChallenge(deps: TeamDeps, member: TeamMember): Promise<string> {
  const token = newSecretToken();
  const now = deps.now();
  await deps.store.challenges.removeExpired(now);
  await deps.store.challenges.insert({ tokenHash: hashToken(token), memberId: member.id, createdAt: now.toISOString(), expiresAt: new Date(now.getTime() + LOGIN_CODE_MS).toISOString() });
  return token;
}

async function finishLogin(deps: TeamDeps, member: TeamMember): Promise<string> {
  await deps.store.members.update(member.id, { lastLoginAt: deps.now().toISOString() });
  return startSession(deps, member);
}

/** Unknown emails are checked against a dummy hash, so they take as long as a wrong password. */
async function memberLogin(deps: TeamDeps, email: string, password: string): Promise<MemberResult | null> {
  const member = await deps.store.members.findByEmail(email);
  const isMatch = await verifyPassword(password, member?.passwordHash ?? (await dummyHash(deps.passwordParams)));
  if (member === null || member.passwordHash === null || !isMatch) return null;
  if (await hasTwoFactor(deps, member.id)) return { kind: "code", challenge: await startLoginChallenge(deps, member) };
  return { kind: "session", cookie: await finishLogin(deps, member) };
}

async function breakGlassLogin(deps: TeamDeps, password: string): Promise<MemberResult | null> {
  const shared = deps.breakGlassPassword;
  if (shared === undefined || !isBreakGlassPassword(password, shared)) return null;
  return (await isBreakGlassOpen(deps)) ? { kind: "session", cookie: breakGlassCookie(shared) } : null;
}

/**
 * Email and password (or the break-glass password alone), behind the rate limit. A matching password
 * with two-factor on keeps the account's failures counted: they are wiped only once the code matches
 * too, so the code step cannot be guessed at by logging in again.
 */
export async function logIn(deps: TeamDeps, input: LoginInput): Promise<LoginOutcome> {
  const keys: LoginKeys = { email: input.email, address: input.address };
  if (await isRateLimited(deps, keys)) return { ok: false, reason: "rate-limited" };
  const result = input.email === null ? await breakGlassLogin(deps, input.password) : await memberLogin(deps, input.email, input.password);
  if (result === null) {
    await recordFailure(deps, keys);
    return { ok: false, reason: "failed" };
  }
  if (result.kind === "code") return { ok: false, reason: "code-needed", challenge: result.challenge };
  await clearAccountFailures(deps, keys.email);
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
  | { readonly ok: false; readonly reason: "expired" | "wrong-code" | "rate-limited" | "code-locked" };

/** The code step: the challenge must be live, the code must match (a wrong one counts as a failed login), then the session starts. */
export async function logInWithCode(deps: TeamDeps, input: CodeInput): Promise<CodeOutcome> {
  if (!isSecretToken(input.challenge)) return { ok: false, reason: "expired" };
  const tokenHash = hashToken(input.challenge);
  const challenge = await deps.store.challenges.find(tokenHash);
  if (challenge === null || new Date(challenge.expiresAt) <= deps.now()) return { ok: false, reason: "expired" };
  const member = await deps.store.members.findById(challenge.memberId);
  if (member === null || member.passwordHash === null) return { ok: false, reason: "expired" };
  const keys: LoginKeys = { email: member.email, address: input.address };
  if (await isRateLimited(deps, keys)) return { ok: false, reason: "rate-limited" };
  if (await isCodeLocked(deps, member.id)) return { ok: false, reason: "code-locked" };
  const factor = await checkSecondFactor(deps, member.id, input.code);
  if (factor === null) {
    await Promise.all([recordFailure(deps, keys), recordCodeFailure(deps, member.id)]);
    return { ok: false, reason: "wrong-code" };
  }
  if ((await deps.store.challenges.consume(tokenHash, deps.now())) === null) return { ok: false, reason: "expired" };
  await Promise.all([clearAccountFailures(deps, member.email), clearCodeFailures(deps, member.id)]);
  return { ok: true, cookie: await finishLogin(deps, member), factor };
}

/** "Start over" on the code step. */
export async function endLoginChallenge(deps: TeamDeps, challenge: string | undefined): Promise<void> {
  if (challenge !== undefined && isSecretToken(challenge)) await deps.store.challenges.consume(hashToken(challenge), deps.now());
}

/** Whether the challenge cookie still opens the code step (the login page shows it straight away). */
export async function isLiveChallenge(deps: TeamDeps, challenge: string | undefined): Promise<boolean> {
  if (challenge === undefined || !isSecretToken(challenge)) return false;
  const found = await deps.store.challenges.find(hashToken(challenge));
  return found !== null && new Date(found.expiresAt) > deps.now();
}
