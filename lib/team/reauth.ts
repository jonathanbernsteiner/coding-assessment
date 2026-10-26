/** Behind the login rate limit, so a stolen session cannot guess its way through. */
import type { TeamDeps } from "./deps.ts";
import { TEAM_MESSAGES, TeamError } from "./errors.ts";
import { verifyPassword } from "./password.ts";
import { attemptSucceeded, beginAttempt } from "./rate-limit.ts";
import type { TeamMember } from "./schema.ts";

export async function confirmPassword(deps: TeamDeps, member: TeamMember, password: string, address: string): Promise<void> {
  const attempt = await beginAttempt(deps, { email: member.email, address });
  if (attempt === null) throw new TeamError(TEAM_MESSAGES.rateLimited);
  if (member.passwordHash === null || !(await verifyPassword(password, member.passwordHash))) throw new TeamError(TEAM_MESSAGES.wrongPassword);
  await attemptSucceeded(deps, attempt);
}
