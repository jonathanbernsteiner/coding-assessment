import { sandboxTimeoutMsOf } from "../../workspace/config.ts";
import { challengeOf } from "../challenges/registry.ts";
import { hasStatus, type Invite } from "../invite/schema.ts";
import { failEnter, startClock } from "../invite/transitions.ts";
import { logError } from "../log.ts";
import { attempt, claim, commit, requireInvite, tokenHint } from "./common.ts";
import type { Deps } from "./deps.ts";
import { USER_MESSAGES } from "./errors.ts";

/**
 * The candidate enters the workspace (opens the browser editor or connects a desktop editor).
 * The first entry starts the clock and gives the sandbox its full time from now on, so time
 * spent between boot and entry is never lost. Later entries, reloads and resets change nothing.
 * If the sandbox cannot be kept alive, the clock stays stopped and the invite carries a message.
 */
export async function enterWorkspace(deps: Deps, token: string): Promise<Invite> {
  const invite = await requireInvite(deps, token);
  if (!hasStatus(invite, "active") || invite.state.startedAt !== null) return invite;
  const { workspace } = invite.state;
  if (workspace === null) return invite;

  const until = new Date(deps.now().getTime() + sandboxTimeoutMsOf(challengeOf(invite.challengeId)));
  const keptAlive = await attempt(() => deps.workspaces.keepAlive(workspace.sandboxId, until));
  if (!keptAlive.ok) {
    logError(`Keep workspace alive for invite ${tokenHint(token)}`, keptAlive.error);
    return (await commit(deps, invite, failEnter(invite, USER_MESSAGES.enterFailed))).invite;
  }
  return (await claim(deps, invite, startClock(invite, deps.now()))) ?? requireInvite(deps, token);
}
