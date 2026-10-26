/**
 * Login tries are counted per account (the email typed, known or not) and per client address over a
 * sliding window; wrong two-factor codes also per member over a day; Forgot password and emailed
 * codes per email or member and address. Every try is recorded first and counted after (security
 * review, finding 5): of N parallel tries only those inside the limit go on, so a burst cannot guess N
 * passwords at once. A successful try takes its own records back. Keys are stored hashed: the table
 * holds no emails or addresses.
 */
import type { TeamDeps } from "./deps.ts";
import { CODE_WINDOW_HOURS, LOGIN_WINDOW_MINUTES, MAX_CODE_FAILURES_PER_DAY, MAX_EMAIL_CODES_PER_WINDOW, MAX_FAILURES_PER_ACCOUNT, MAX_FAILURES_PER_ADDRESS, MAX_RESET_REQUESTS_PER_ADDRESS, MAX_RESET_REQUESTS_PER_EMAIL } from "./policy.ts";
import { hashToken } from "./tokens.ts";

const MINUTE_MS = 60_000;
export const LOGIN_WINDOW_MS = LOGIN_WINDOW_MINUTES * MINUTE_MS;
export const CODE_WINDOW_MS = CODE_WINDOW_HOURS * 60 * MINUTE_MS;

export interface LoginKeys {
  /** The email as typed (trimmed, lower case); null for the break-glass login, which counts as one account. */
  readonly email: string | null;
  readonly address: string;
}

/** One recorded try, for taking it back when it succeeds. */
export interface Attempt {
  readonly keys: LoginKeys;
  readonly at: Date;
}

const accountKey = (email: string | null) => hashToken(email === null ? "break-glass" : `email:${email}`);
const addressKey = (address: string) => hashToken(`address:${address}`);
const codeKey = (memberId: string) => hashToken(`code:${memberId}`);
const resetEmailKey = (email: string) => hashToken(`reset-email:${email}`);
const resetAddressKey = (address: string) => hashToken(`reset-address:${address}`);
const emailCodeKey = (memberId: string) => hashToken(`email-code-sent:${memberId}`);
/** Rows are kept as long as the longest window that counts them. */
const pruneBefore = (now: Date) => new Date(now.getTime() - CODE_WINDOW_MS);

interface Limit {
  readonly keyHash: string;
  readonly max: number;
  readonly windowMs: number;
}

/** Records one try under every limit at once, then counts: true when every count, this try included, is within its limit. */
async function recordThenCount(deps: TeamDeps, limits: readonly Limit[], now: Date): Promise<boolean> {
  const entries = limits.map(({ keyHash, windowMs }) => ({ keyHash, since: new Date(now.getTime() - windowMs) }));
  const { attempts } = deps.store;
  const counts =
    attempts.recordAndCount !== undefined
      ? await attempts.recordAndCount(entries, now, pruneBefore(now))
      : await (async () => {
          await Promise.all(entries.map(({ keyHash }) => attempts.record(keyHash, now)));
          await attempts.removeBefore(pruneBefore(now));
          return Promise.all(entries.map(({ keyHash, since }) => attempts.countSince(keyHash, since)));
        })();
  return counts.every((count, index) => count <= (limits[index]?.max ?? 0));
}

const loginLimits = (keys: LoginKeys): readonly Limit[] => [
  { keyHash: accountKey(keys.email), max: MAX_FAILURES_PER_ACCOUNT, windowMs: LOGIN_WINDOW_MS },
  { keyHash: addressKey(keys.address), max: MAX_FAILURES_PER_ADDRESS, windowMs: LOGIN_WINDOW_MS },
];

/** A password or code try: recorded against the account and the address; null when either limit is reached (no check runs then). */
export async function beginAttempt(deps: TeamDeps, keys: LoginKeys): Promise<Attempt | null> {
  const at = deps.now();
  return (await recordThenCount(deps, loginLimits(keys), at)) ? { keys, at } : null;
}

/** The try was right: the account's count starts over, the address loses this one try. */
export async function attemptSucceeded(deps: TeamDeps, attempt: Attempt): Promise<void> {
  await Promise.all([deps.store.attempts.clear(accountKey(attempt.keys.email)), deps.store.attempts.removeAt(addressKey(attempt.keys.address), attempt.at)]);
}

/**
 * The password matched but a second step follows: this try is taken back, the account's earlier
 * failures stay (wrong codes among them) until the code matches too.
 */
export async function passwordStepPassed(deps: TeamDeps, attempt: Attempt): Promise<void> {
  await Promise.all([deps.store.attempts.removeAt(accountKey(attempt.keys.email), attempt.at), deps.store.attempts.removeAt(addressKey(attempt.keys.address), attempt.at)]);
}

/** One more code try for the member's daily count; false when the day's limit of wrong codes is reached. */
export async function beginCodeAttempt(deps: TeamDeps, memberId: string): Promise<boolean> {
  return recordThenCount(deps, [{ keyHash: codeKey(memberId), max: MAX_CODE_FAILURES_PER_DAY, windowMs: CODE_WINDOW_MS }], deps.now());
}

export async function clearCodeFailures(deps: TeamDeps, memberId: string): Promise<void> {
  await deps.store.attempts.clear(codeKey(memberId));
}

/** A successful login some other way (a set-up at the login): the account's count starts over. */
export async function clearAccountFailures(deps: TeamDeps, email: string | null): Promise<void> {
  await deps.store.attempts.clear(accountKey(email));
}

export interface ResetKeys {
  readonly email: string;
  readonly address: string;
}

/** A Forgot password request, never a failed login nor the other way round; false past 3 per email or 10 per address. */
export async function tryResetRequest(deps: TeamDeps, keys: ResetKeys): Promise<boolean> {
  return recordThenCount(
    deps,
    [
      { keyHash: resetEmailKey(keys.email), max: MAX_RESET_REQUESTS_PER_EMAIL, windowMs: LOGIN_WINDOW_MS },
      { keyHash: resetAddressKey(keys.address), max: MAX_RESET_REQUESTS_PER_ADDRESS, windowMs: LOGIN_WINDOW_MS },
    ],
    deps.now(),
  );
}

/** One more emailed login code for the member; false past MAX_EMAIL_CODES_PER_WINDOW. */
export async function tryEmailCodeSend(deps: TeamDeps, memberId: string): Promise<boolean> {
  return recordThenCount(deps, [{ keyHash: emailCodeKey(memberId), max: MAX_EMAIL_CODES_PER_WINDOW, windowMs: LOGIN_WINDOW_MS }], deps.now());
}
