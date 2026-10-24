import type { Challenge } from "../challenges/schema.ts";
import { hasStatus, type Invite, type InviteIn, type InviteStatus } from "../invite/schema.ts";
import { isTimeUp } from "../invite/timer.ts";
import { abandonUnattended, isUnattended } from "../invite/transitions.ts";
import { logError } from "../log.ts";
import { commit, findInvite, stopQuietly, tokenHint } from "./common.ts";
import type { Deps } from "./deps.ts";
import { submitAssessment } from "./submit.ts";

/** Invites that may still need an automatic submit. */
const OPEN_STATUSES: readonly InviteStatus[] = ["active", "resetting", "submitting"];

const isDue = (invite: Invite, deps: Deps, challenge: Pick<Challenge, "timeLimitMinutes">): boolean =>
  hasStatus(invite, "active") && isTimeUp(invite.state.startedAt, deps.now(), deps.timeLimitMsOf(challenge));

/** The safety stop: a workspace nobody entered goes back to the start and its sandbox is stopped. */
async function releaseUnattended(deps: Deps, invite: InviteIn<"active">): Promise<Invite> {
  const result = await commit(deps, invite, abandonUnattended(invite));
  const { workspace } = invite.state;
  if (result.saved && workspace !== null) await stopQuietly(deps, workspace.sandboxId, "an unattended boot");
  return result.invite;
}

/**
 * Runs on every request for an invite: settles crashed claims, releases a booted workspace
 * nobody entered in time, and, once the time limit has passed without a submit, submits
 * automatically. Null for an unknown token.
 */
export async function syncInvite(deps: Deps, token: string): Promise<Invite | null> {
  const invite = await findInvite(deps, token);
  if (invite === null) return null;
  const challenge = await deps.challenges.get(invite.challengeId);
  if (isUnattended(invite, deps.now(), challenge)) return releaseUnattended(deps, invite);
  if (!isDue(invite, deps, challenge)) return invite;
  return submitAssessment(deps, token, "time_up");
}

export interface SweepResult {
  readonly checked: number;
  readonly submitted: number;
  readonly failed: number;
}

/** For a cron: syncs every open invite, so time-up submits also happen when nobody has the page open. */
export async function sweepDueInvites(deps: Deps): Promise<SweepResult> {
  const open = await deps.invites.listByStatus(OPEN_STATUSES);
  const results = await Promise.allSettled(open.map((invite) => syncInvite(deps, invite.token)));
  results.forEach((result, index) => {
    if (result.status === "rejected") logError(`Sweep invite ${tokenHint(open[index].token)}`, result.reason);
  });
  return {
    checked: open.length,
    submitted: results.filter((r) => r.status === "fulfilled" && r.value?.state.status === "submitted").length,
    failed: results.filter((r) => r.status === "rejected").length,
  };
}
