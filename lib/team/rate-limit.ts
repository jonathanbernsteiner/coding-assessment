/**
 * Failed logins are counted per account (the email typed, known or not) and per client address
 * over a sliding window. Past either limit every attempt is refused, the right password too, until
 * the window has moved on. Wrong two-factor codes also count per member over a day. Keys are stored
 * hashed, so the table holds no emails or addresses.
 */
import type { TeamDeps } from "./deps.ts";
import { CODE_WINDOW_HOURS, LOGIN_WINDOW_MINUTES, MAX_CODE_FAILURES_PER_DAY, MAX_FAILURES_PER_ACCOUNT, MAX_FAILURES_PER_ADDRESS, MAX_RESET_REQUESTS_PER_ADDRESS, MAX_RESET_REQUESTS_PER_EMAIL } from "./policy.ts";
import { hashToken } from "./tokens.ts";

const MINUTE_MS = 60_000;
export const LOGIN_WINDOW_MS = LOGIN_WINDOW_MINUTES * MINUTE_MS;
export const CODE_WINDOW_MS = CODE_WINDOW_HOURS * 60 * MINUTE_MS;

export interface LoginKeys {
  /** The email as typed (trimmed, lower case); null for the break-glass login, which counts as one account. */
  readonly email: string | null;
  readonly address: string;
}

const accountKey = (email: string | null) => hashToken(email === null ? "break-glass" : `email:${email}`);
const addressKey = (address: string) => hashToken(`address:${address}`);
const windowStart = (deps: TeamDeps) => new Date(deps.now().getTime() - LOGIN_WINDOW_MS);
/** Rows are kept as long as the longest window that counts them. */
const pruneBefore = (deps: TeamDeps) => new Date(deps.now().getTime() - CODE_WINDOW_MS);

export async function isRateLimited(deps: TeamDeps, keys: LoginKeys): Promise<boolean> {
  const since = windowStart(deps);
  const [account, address] = await Promise.all([
    deps.store.attempts.countSince(accountKey(keys.email), since),
    deps.store.attempts.countSince(addressKey(keys.address), since),
  ]);
  return account >= MAX_FAILURES_PER_ACCOUNT || address >= MAX_FAILURES_PER_ADDRESS;
}

/** Counts one failure against both keys and forgets failures older than the window. */
export async function recordFailure(deps: TeamDeps, keys: LoginKeys): Promise<void> {
  const now = deps.now();
  await Promise.all([deps.store.attempts.record(accountKey(keys.email), now), deps.store.attempts.record(addressKey(keys.address), now)]);
  await deps.store.attempts.removeBefore(pruneBefore(deps));
}

/** A successful login wipes the account's failures; the address keeps its count. */
export async function clearAccountFailures(deps: TeamDeps, email: string | null): Promise<void> {
  await deps.store.attempts.clear(accountKey(email));
}

/** Forgot password requests, under keys of their own: a reset never counts as a failed login, nor the other way round. */
const resetEmailKey = (email: string) => hashToken(`reset-email:${email}`);
const resetAddressKey = (address: string) => hashToken(`reset-address:${address}`);

export interface ResetKeys {
  readonly email: string;
  readonly address: string;
}

export async function isResetLimited(deps: TeamDeps, keys: ResetKeys): Promise<boolean> {
  const since = windowStart(deps);
  const [email, address] = await Promise.all([deps.store.attempts.countSince(resetEmailKey(keys.email), since), deps.store.attempts.countSince(resetAddressKey(keys.address), since)]);
  return email >= MAX_RESET_REQUESTS_PER_EMAIL || address >= MAX_RESET_REQUESTS_PER_ADDRESS;
}

export async function recordResetRequest(deps: TeamDeps, keys: ResetKeys): Promise<void> {
  const now = deps.now();
  await Promise.all([deps.store.attempts.record(resetEmailKey(keys.email), now), deps.store.attempts.record(resetAddressKey(keys.address), now)]);
  await deps.store.attempts.removeBefore(pruneBefore(deps));
}

/** Wrong two-factor codes of one member over CODE_WINDOW_HOURS, apart from the 15 minute login count. */
const codeKey = (memberId: string) => hashToken(`code:${memberId}`);

export async function isCodeLocked(deps: TeamDeps, memberId: string): Promise<boolean> {
  const since = new Date(deps.now().getTime() - CODE_WINDOW_MS);
  return (await deps.store.attempts.countSince(codeKey(memberId), since)) >= MAX_CODE_FAILURES_PER_DAY;
}

export async function recordCodeFailure(deps: TeamDeps, memberId: string): Promise<void> {
  await deps.store.attempts.record(codeKey(memberId), deps.now());
}

export async function clearCodeFailures(deps: TeamDeps, memberId: string): Promise<void> {
  await deps.store.attempts.clear(codeKey(memberId));
}
