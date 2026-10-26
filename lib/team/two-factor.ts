/**
 * Two-factor per teammate (Settings > Individual, Security card):
 * an authenticator app (TOTP) enrolled with a QR code or the setup key, ten recovery codes, a code
 * at every login once it is on. The app's key is sealed with SETTINGS_ENCRYPTION_KEY; recovery
 * codes are stored as SHA-256. An owner can reset a teammate's two-factor (a lost phone).
 */
import { randomBytes } from "node:crypto";
import { COMPANY } from "../assessment.ts";
import { logError } from "../log.ts";
import { openSecret, sealSecret, SecretUnreadableError } from "../settings/secret-box.ts";
import type { TeamDeps } from "./deps.ts";
import { TEAM_MESSAGES, TeamError } from "./errors.ts";
import { RECOVERY_CODE_COUNT } from "./policy.ts";
import { attemptSucceeded, beginAttempt } from "./rate-limit.ts";
import { useEmailCode } from "./email-codes.ts";
import { isTwoFactorRequiredFor } from "./two-factor-rule.ts";
import { notifyMember } from "./security-notice.ts";
import { confirmPassword } from "./reauth.ts";
import { type Actor, canManageTeam, type TeamMember } from "./schema.ts";
import { startSession } from "./session.ts";
import { hashToken } from "./tokens.ts";
import { base32Encode, matchingStep, newTotpSecret, otpauthUri, TOTP_CODE_PATTERN } from "./totp.ts";

/** What the app lists the entry under. */
const TWO_FACTOR_ISSUER = `${COMPANY} reviews`;
/** 120 bits: ASVS 5.0 6.5.2 lets look-up secrets of 112 bits or more be stored as a plain SHA-256. */
const RECOVERY_CODE_BYTES = 15;
const RECOVERY_GROUP = 4;
/** "k7qm-3xwa-p2rt-9bzc-4hny-q2vd": six groups of base32; four-group codes from an older version still work until renewed. */
const RECOVERY_CODE_PATTERN = /^[a-z2-7]{4}(-?[a-z2-7]{4}){3}((-?[a-z2-7]{4}){2})?$/;

const sealPurpose = (memberId: string) => `team-totp:${memberId}`;

function ownMember(actor: Actor): TeamMember {
  if (actor.kind !== "member") throw new TeamError(TEAM_MESSAGES.ownLoginOnly);
  return actor.member;
}

function requireKey(deps: TeamDeps): Buffer {
  if (deps.secretKey === undefined) throw new TeamError(TEAM_MESSAGES.twoFactorUnavailable);
  return deps.secretKey;
}

const newRecoveryCode = () => base32Encode(randomBytes(RECOVERY_CODE_BYTES)).toLowerCase().match(new RegExp(`.{${RECOVERY_GROUP}}`, "g"))?.join("-") ?? "";
/** Stored and compared without dashes and in lower case, as people type them. */
const normalCode = (code: string) => code.trim().toLowerCase().replace(/\s+/g, "");
const recoveryHash = (code: string) => hashToken(`recovery:${normalCode(code).replaceAll("-", "")}`);

export interface TwoFactorStatus {
  readonly isOn: boolean;
  readonly recoveryCodesLeft: number;
  /** SETTINGS_ENCRYPTION_KEY is set, so it can be turned on here. */
  readonly isAvailable: boolean;
}

export async function twoFactorStatus(deps: TeamDeps, memberId: string): Promise<TwoFactorStatus> {
  const record = await deps.store.twoFactor.find(memberId);
  const isOn = record !== null && record.enabledAt !== null;
  return { isOn, recoveryCodesLeft: isOn ? await deps.store.twoFactor.countRecoveryCodes(memberId) : 0, isAvailable: deps.secretKey !== undefined };
}

export const hasTwoFactor = async (deps: TeamDeps, memberId: string): Promise<boolean> => (await deps.store.twoFactor.find(memberId))?.enabledAt != null;

export interface Enrolment {
  /** The setup key, base32, for typing into the app. */
  readonly secret: string;
  /** otpauth://totp/…: what the QR code holds. */
  readonly uri: string;
}

/** Step 1: a new key for the app. Nothing changes for the login until a code from the app confirms it. */
export async function beginEnrolment(deps: TeamDeps, actor: Actor): Promise<Enrolment> {
  return beginEnrolmentFor(deps, ownMember(actor));
}

/** Step 1 for a member: from Settings, or at the login while two-factor is required (lib/team/login-setup.ts). */
export async function beginEnrolmentFor(deps: TeamDeps, member: TeamMember): Promise<Enrolment> {
  const key = requireKey(deps);
  const secret = newTotpSecret();
  const record = { memberId: member.id, sealedSecret: sealSecret(secret, key, sealPurpose(member.id)), enabledAt: null, lastStep: null, createdAt: deps.now().toISOString() };
  if (!(await deps.store.twoFactor.begin(record))) throw new TeamError(TEAM_MESSAGES.twoFactorAlreadyOn);
  return { secret, uri: otpauthUri({ issuer: TWO_FACTOR_ISSUER, account: member.email, secret }) };
}

export interface ConfirmedEnrolment {
  /** Shown once; only their hashes are kept. */
  readonly recoveryCodes: readonly string[];
  /** This login goes on with a fresh session; every other login of the member ended. */
  readonly cookie: string;
}

/** Step 2: the current password and the first code from the app turn two-factor on, hand out the recovery codes and end the other logins. */
export async function confirmEnrolment(deps: TeamDeps, actor: Actor, code: string, password: string, address: string): Promise<ConfirmedEnrolment> {
  const member = ownMember(actor);
  await confirmPassword(deps, member, password, address);
  const recoveryCodes = await enableTwoFactor(deps, member, code, address);
  await endLogins(deps, member.id);
  return { recoveryCodes, cookie: await startSession(deps, member) };
}

/** The first code from the app turns it on: answers the recovery codes (shown once). The caller ends the right logins. */
export async function enableTwoFactor(deps: TeamDeps, member: TeamMember, code: string, address: string): Promise<readonly string[]> {
  const key = requireKey(deps);
  const attempt = await beginAttempt(deps, { email: member.email, address });
  if (attempt === null) throw new TeamError(TEAM_MESSAGES.rateLimited);
  const record = await deps.store.twoFactor.find(member.id);
  if (record === null || record.enabledAt !== null) throw new TeamError(TEAM_MESSAGES.twoFactorNotStarted);
  const step = matchingStep(openSecret(record.sealedSecret, key, sealPurpose(member.id)), normalCode(code), deps.now());
  if (step === null) throw new TeamError(TEAM_MESSAGES.enrolCode);
  const recoveryCodes = Array.from({ length: RECOVERY_CODE_COUNT }, newRecoveryCode);
  if (!(await deps.store.twoFactor.enable(member.id, deps.now(), recoveryCodes.map(recoveryHash)))) throw new TeamError(TEAM_MESSAGES.twoFactorNotStarted);
  await deps.store.twoFactor.useStep(member.id, step);
  await attemptSucceeded(deps, attempt);
  return recoveryCodes;
}

/** Two-factor off, after the current password: the app's key and the recovery codes are deleted. */
export async function disableTwoFactor(deps: TeamDeps, actor: Actor, password: string, address: string): Promise<void> {
  const member = ownMember(actor);
  if (await isTwoFactorRequiredFor(deps, member)) throw new TeamError(TEAM_MESSAGES.twoFactorRequired);
  await confirmPassword(deps, member, password, address);
  await deps.store.twoFactor.remove(member.id);
  await notifyMember(deps, member, "two-factor-off");
}

/** Ten new recovery codes, after the current password; the old ones stop working. */
export async function renewRecoveryCodes(deps: TeamDeps, actor: Actor, password: string, address: string): Promise<readonly string[]> {
  const member = ownMember(actor);
  await confirmPassword(deps, member, password, address);
  if (!(await hasTwoFactor(deps, member.id))) throw new TeamError(TEAM_MESSAGES.twoFactorOff);
  const codes = Array.from({ length: RECOVERY_CODE_COUNT }, newRecoveryCode);
  await deps.store.twoFactor.replaceRecoveryCodes(member.id, codes.map(recoveryHash));
  return codes;
}

/**
 * Ends every login of a member, the half done ones waiting for a code too, and voids every link still
 * open for the account: setup and reset links and a login email change waiting to be confirmed.
 */
export async function endLogins(deps: TeamDeps, memberId: string): Promise<void> {
  await Promise.all([deps.store.sessions.removeAllOf(memberId), deps.store.challenges.removeAllOf(memberId), deps.store.emailChanges.removeAllOf(memberId), deps.store.links.removeOpenOf(memberId), deps.store.emailCodes.remove(memberId)]);
}

/** An owner turns a teammate's two-factor off (a lost phone): they log in with their password alone, then set it up again. Their logins end. */
export async function resetTwoFactorFor(deps: TeamDeps, actor: Actor, memberId: string): Promise<TeamMember> {
  if (!canManageTeam(actor)) throw new TeamError(TEAM_MESSAGES.ownersOnly);
  if (actor.kind === "member" && actor.member.id === memberId) throw new TeamError(TEAM_MESSAGES.notYourself);
  const member = await deps.store.members.findById(memberId);
  if (member === null) throw new TeamError(TEAM_MESSAGES.notFound);
  if (!(await hasTwoFactor(deps, memberId))) throw new TeamError(TEAM_MESSAGES.twoFactorOff);
  await deps.store.twoFactor.remove(memberId);
  await endLogins(deps, memberId);
  await notifyMember(deps, member, "two-factor-reset");
  return member;
}

export type SecondFactor = "app" | "recovery-code" | "email";

/**
 * The second step of a login: a code from the app (each 30 second code works once) or an unused
 * recovery code (used up). Null when it matches neither. Without SETTINGS_ENCRYPTION_KEY only
 * recovery codes work, so nobody is locked out by a missing key.
 */
export async function checkSecondFactor(deps: TeamDeps, memberId: string, rawCode: string, challengeHash: string): Promise<SecondFactor | null> {
  const code = normalCode(rawCode);
  if (RECOVERY_CODE_PATTERN.test(code)) return (await deps.store.twoFactor.useRecoveryCode(memberId, recoveryHash(code), deps.now())) ? "recovery-code" : null;
  const record = await deps.store.twoFactor.find(memberId);
  if (record === null || record.enabledAt === null || !TOTP_CODE_PATTERN.test(code)) return null;
  const step = deps.secretKey === undefined ? null : matchingStep(appSecret(record.sealedSecret, deps.secretKey, memberId), code, deps.now());
  if (step !== null && (await deps.store.twoFactor.useStep(memberId, step))) return "app";
  return (await useEmailCode(deps, memberId, challengeHash, code)) ? "email" : null;
}

/** The app's key; "" (matches no code) when SETTINGS_ENCRYPTION_KEY changed since it was sealed, which is logged. */
function appSecret(sealed: string, key: Buffer, memberId: string): string {
  try {
    return openSecret(sealed, key, sealPurpose(memberId));
  } catch (error: unknown) {
    if (!(error instanceof SecretUnreadableError)) throw error;
    logError(`Two-factor key of member ${memberId} does not open with SETTINGS_ENCRYPTION_KEY; only recovery codes work`, error);
    return "";
  }
}
