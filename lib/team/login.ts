import { breakGlassCookie, isBreakGlassOpen, isBreakGlassPassword } from "./break-glass.ts";
import type { TeamDeps } from "./deps.ts";
import { dummyHash, verifyPassword } from "./password.ts";
import { clearAccountFailures, isRateLimited, type LoginKeys, recordFailure } from "./rate-limit.ts";
import { startSession } from "./session.ts";

export interface LoginInput {
  /** Trimmed and lower case. Null: the break-glass login with REVIEWER_PASSWORD. */
  readonly email: string | null;
  readonly password: string;
  /** The client's address, for the rate limit. */
  readonly address: string;
}

export type LoginOutcome =
  | { readonly ok: true; readonly cookie: string }
  | { readonly ok: false; readonly reason: "failed" | "rate-limited" };

/** The cookie for a member whose password matches. Unknown emails are checked against a dummy hash, so they take as long. */
async function memberLogin(deps: TeamDeps, email: string, password: string): Promise<string | null> {
  const member = await deps.store.members.findByEmail(email);
  const isMatch = await verifyPassword(password, member?.passwordHash ?? (await dummyHash(deps.passwordParams)));
  if (member === null || member.passwordHash === null || !isMatch) return null;
  await deps.store.members.update(member.id, { lastLoginAt: deps.now().toISOString() });
  return startSession(deps, member);
}

async function breakGlassLogin(deps: TeamDeps, password: string): Promise<string | null> {
  const shared = deps.breakGlassPassword;
  if (shared === undefined || !isBreakGlassPassword(password, shared)) return null;
  return (await isBreakGlassOpen(deps)) ? breakGlassCookie(shared) : null;
}

/** Email and password (or the break-glass password alone), behind the rate limit. */
export async function logIn(deps: TeamDeps, input: LoginInput): Promise<LoginOutcome> {
  const keys: LoginKeys = { email: input.email, address: input.address };
  if (await isRateLimited(deps, keys)) return { ok: false, reason: "rate-limited" };
  const cookie = input.email === null ? await breakGlassLogin(deps, input.password) : await memberLogin(deps, input.email, input.password);
  if (cookie === null) {
    await recordFailure(deps, keys);
    return { ok: false, reason: "failed" };
  }
  await clearAccountFailures(deps, keys.email);
  return { ok: true, cookie };
}
