import { refresh } from "next/cache";
import { logError } from "../../../lib/log.ts";
import { currentActor } from "../../../lib/server/reviewer-session.ts";
import { teamDeps } from "../../../lib/server/team-context.ts";
import type { TeamDeps } from "../../../lib/team/deps.ts";
import { TEAM_MESSAGES, TeamError } from "../../../lib/team/errors.ts";
import type { Actor } from "../../../lib/team/schema.ts";

export type Failure = { readonly ok: false; readonly message: string };

export const failure = (message: string): Failure => ({ ok: false, message });

/** Login check, then the work on the team store; a TeamError's text is shown, anything else is logged. The page refreshes after. */
export async function guardedTeam<T>(label: string, work: (deps: TeamDeps, actor: Actor) => Promise<T>): Promise<T | Failure> {
  try {
    const actor = await currentActor();
    if (actor === null) return failure(TEAM_MESSAGES.loggedOut);
    const result = await work(teamDeps(), actor);
    refresh();
    return result;
  } catch (error: unknown) {
    if (error instanceof TeamError) return failure(error.message);
    logError(`${label} action`, error);
    return failure(TEAM_MESSAGES.unexpected);
  }
}
