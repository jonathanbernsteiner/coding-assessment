/**
 * Failed logins are counted per account (the email typed, known or not) and per client address
 * over a sliding window. Past either limit every attempt is refused, the right password too, until
 * the window has moved on. Keys are stored hashed, so the table holds no emails or addresses.
 */
import type { TeamDeps } from "./deps.ts";
import { LOGIN_WINDOW_MINUTES, MAX_FAILURES_PER_ACCOUNT, MAX_FAILURES_PER_ADDRESS } from "./policy.ts";
import { hashToken } from "./tokens.ts";

const MINUTE_MS = 60_000;
export const LOGIN_WINDOW_MS = LOGIN_WINDOW_MINUTES * MINUTE_MS;

export interface LoginKeys {
  /** The email as typed (trimmed, lower case); null for the break-glass login, which counts as one account. */
  readonly email: string | null;
  readonly address: string;
}

const accountKey = (email: string | null) => hashToken(email === null ? "break-glass" : `email:${email}`);
const addressKey = (address: string) => hashToken(`address:${address}`);
const windowStart = (deps: TeamDeps) => new Date(deps.now().getTime() - LOGIN_WINDOW_MS);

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
  await deps.store.attempts.removeBefore(windowStart(deps));
}

/** A successful login wipes the account's failures; the address keeps its count. */
export async function clearAccountFailures(deps: TeamDeps, email: string | null): Promise<void> {
  await deps.store.attempts.clear(accountKey(email));
}
