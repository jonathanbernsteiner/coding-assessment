import { hasStatus, type Invite, type InviteIn } from "../invite/schema.ts";
import { withWalkthrough } from "../invite/transitions.ts";
import { logError } from "../log.ts";
import { isRecordingExpired } from "../walkthrough/retention.ts";
import { tokenHint } from "./common.ts";
import type { Deps } from "./deps.ts";

export interface RetentionResult {
  readonly checked: number;
  readonly deleted: number;
  readonly failed: number;
}

type RetentionDeps = Pick<Deps, "invites" | "recordings" | "media" | "now">;

function withExpiredRecording(invite: Invite, now: Date): invite is InviteIn<"submitted"> {
  return hasStatus(invite, "submitted") && invite.state.walkthrough !== null && isRecordingExpired(invite.state.walkthrough, now);
}

/**
 * Deletes the video files (and the answer clips cut from them) and marks the walkthrough. The
 * offsets and transcripts stay for the review page.
 * If the mark loses to a concurrent save, the files are gone anyway and the next run marks it.
 */
async function deleteRecording(deps: RetentionDeps, invite: InviteIn<"submitted">, now: Date): Promise<void> {
  const { walkthrough } = invite.state;
  if (walkthrough === null) return;
  await deps.recordings.deleteRecording(invite.token);
  await deps.media.deleteAll(invite.token);
  await deps.invites.save(withWalkthrough(invite, { ...walkthrough, recordingDeletedAt: now.toISOString() }), invite.version);
}

/**
 * Deletes every walkthrough recording older than RECORDING_RETENTION_MONTHS. Not scheduled:
 * call it from a cron route or a script once hosting is set up. One failure does not stop the rest.
 */
export async function deleteExpiredRecordings(deps: RetentionDeps): Promise<RetentionResult> {
  const now = deps.now();
  const submitted = await deps.invites.listByStatus(["submitted"]);
  const expired = submitted.filter((invite) => withExpiredRecording(invite, now));
  const results = await Promise.allSettled(expired.map((invite) => deleteRecording(deps, invite, now)));
  results.forEach((result, index) => {
    if (result.status === "rejected") logError(`Delete recording of invite ${tokenHint(expired[index].token)}`, result.reason);
  });
  const failed = results.filter((result) => result.status === "rejected").length;
  return { checked: submitted.length, deleted: expired.length - failed, failed };
}
