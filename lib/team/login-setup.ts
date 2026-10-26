/**
 * Setting two-factor up inside the login, while it is required for everyone (lib/team/two-factor-rule.ts):
 * the password matched, the challenge cookie stands for that, and no session exists until the app
 * is set up and the recovery codes were shown. Nothing else in the app is reachable in between.
 */
import type { TeamDeps } from "./deps.ts";
import { TEAM_MESSAGES, TeamError } from "./errors.ts";
import { finishLogin, liveChallengeOf } from "./login.ts";
import { clearAccountFailures, clearCodeFailures } from "./rate-limit.ts";
import type { TeamMember } from "./schema.ts";
import { hashToken } from "./tokens.ts";
import { beginEnrolmentFor, enableTwoFactor, type Enrolment, hasTwoFactor } from "./two-factor.ts";

/** The member whose login is in the set-up step; a TeamError when the login expired or needs no set-up. */
async function setupMember(deps: TeamDeps, challenge: string | undefined): Promise<TeamMember> {
  const live = await liveChallengeOf(deps, challenge);
  if (live === null) throw new TeamError(TEAM_MESSAGES.codeExpired);
  if (live.step !== "setup") throw new TeamError(TEAM_MESSAGES.twoFactorAlreadyOn);
  return live.member;
}

/** The QR code and setup key for the app (a new key each time the step opens). */
export async function beginLoginSetup(deps: TeamDeps, challenge: string | undefined): Promise<Enrolment> {
  return beginEnrolmentFor(deps, await setupMember(deps, challenge));
}

/** The first code from the app turns two-factor on and answers the recovery codes; the login is not finished yet. Old sessions of the member end. */
export async function confirmLoginSetup(deps: TeamDeps, challenge: string | undefined, code: string, address: string): Promise<readonly string[]> {
  const member = await setupMember(deps, challenge);
  const codes = await enableTwoFactor(deps, member, code, address);
  await deps.store.sessions.removeAllOf(member.id);
  return codes;
}

/** "I saved them": only once two-factor is on does the challenge turn into a session (cookie value). */
export async function finishLoginSetup(deps: TeamDeps, challenge: string | undefined): Promise<string> {
  const live = await liveChallengeOf(deps, challenge);
  if (live === null || challenge === undefined) throw new TeamError(TEAM_MESSAGES.codeExpired);
  if (!(await hasTwoFactor(deps, live.member.id))) throw new TeamError(TEAM_MESSAGES.setupNotDone);
  if ((await deps.store.challenges.consume(hashToken(challenge), deps.now())) === null) throw new TeamError(TEAM_MESSAGES.codeExpired);
  await Promise.all([clearAccountFailures(deps, live.member.email), clearCodeFailures(deps, live.member.id)]);
  return finishLogin(deps, live.member);
}
