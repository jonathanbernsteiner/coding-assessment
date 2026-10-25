import { hasStatus, type Invite } from "../invite/schema.ts";
import { isTimeUp } from "../invite/timer.ts";
import { beginReset, completeReset, failReset } from "../invite/transitions.ts";
import { logError } from "../log.ts";
import { attempt, claim, commit, commitWorkspace, requireInvite, stopQuietly, tokenHint } from "./common.ts";
import type { Deps } from "./deps.ts";
import { CLOSING_NOTICES, USER_MESSAGES } from "./errors.ts";

/**
 * Stops the candidate's sandbox and boots a fresh one from the starter repo.
 * The clock keeps running (or keeps waiting for the first entry); once time is up there is nothing left to reset.
 */
export async function resetWorkspace(deps: Deps, token: string): Promise<Invite> {
  const invite = await requireInvite(deps, token);
  const challenge = await deps.challenges.get(invite.challengeId);
  if (!hasStatus(invite, "active") || isTimeUp(invite.state.startedAt, deps.now(), deps.timeLimitMsOf(challenge))) {
    return invite;
  }
  const resetting = await claim(deps, invite, beginReset(invite, deps.now()));
  if (resetting === null) return requireInvite(deps, token);

  const { previous } = resetting.state;
  if (previous !== null) await stopQuietly(deps, previous.sandboxId, "a reset", CLOSING_NOTICES.reset);

  const created = await attempt(() => deps.workspaces.create(challenge));
  if (!created.ok) {
    logError(`Reset workspace for invite ${tokenHint(token)}`, created.error);
    return (await commit(deps, resetting, failReset(resetting, USER_MESSAGES.resetFailed))).invite;
  }
  const active = completeReset(resetting, created.value, deps.now());
  return commitWorkspace(deps, resetting, active, created.value.sandboxId, "an unsaved reset");
}
