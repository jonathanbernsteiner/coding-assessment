/**
 * Asking for the current password again before a change that could lock the owner of an account
 * out (a new password, a new login email, two-factor off). Behind the login rate limit, so a
 * stolen session cannot guess its way through.
 */
import type { TeamDeps } from "./deps.ts";
import { TEAM_MESSAGES, TeamError } from "./errors.ts";
import { verifyPassword } from "./password.ts";
import { clearAccountFailures, isRateLimited, recordFailure } from "./rate-limit.ts";
import type { TeamMember } from "./schema.ts";

export async function confirmPassword(deps: TeamDeps, member: TeamMember, password: string, address: string): Promise<void> {
  const keys = { email: member.email, address };
  if (await isRateLimited(deps, keys)) throw new TeamError(TEAM_MESSAGES.rateLimited);
  if (member.passwordHash !== null && (await verifyPassword(password, member.passwordHash))) {
    await clearAccountFailures(deps, member.email);
    return;
  }
  await recordFailure(deps, keys);
  throw new TeamError(TEAM_MESSAGES.wrongPassword);
}
