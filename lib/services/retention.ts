import { hasStatus, type Invite, type InviteIn } from "../invite/schema.ts";
import { withWalkthrough } from "../invite/transitions.ts";
import { logError } from "../log.ts";
import { readOrganisationStrictly } from "../settings/organisation.ts";
import type { SettingsRepository } from "../settings/repository.ts";
import { isRecordingExpired, RECORDING_RETENTION_MONTHS } from "../walkthrough/retention.ts";
import { tokenHint } from "./common.ts";
import type { Deps } from "./deps.ts";

export interface RetentionResult {
  readonly checked: number;
  readonly deleted: number;
  readonly failed: number;
}

type RetentionDeps = Pick<Deps, "invites" | "recordings" | "media" | "now">;

function withExpiredRecording(invite: Invite, now: Date, months: number | null): invite is InviteIn<"submitted"> {
  return hasStatus(invite, "submitted") && invite.state.walkthrough !== null && isRecordingExpired(invite.state.walkthrough, now, months);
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
 * Deletes every walkthrough recording older than `months` (Settings > Organisation, 6 by default;
 * null, "Keep", deletes nothing). Runs daily from /api/cron/retention (vercel.json). One failure
 * does not stop the rest.
 */
export async function deleteExpiredRecordings(deps: RetentionDeps, months: number | null = RECORDING_RETENTION_MONTHS): Promise<RetentionResult> {
  const now = deps.now();
  const submitted = await deps.invites.listByStatus(["submitted"]);
  const expired = submitted.filter((invite) => withExpiredRecording(invite, now, months));
  const results = await Promise.allSettled(expired.map((invite) => deleteRecording(deps, invite, now)));
  results.forEach((result, index) => {
    if (result.status === "rejected") logError(`Delete recording of invite ${tokenHint(expired[index].token)}`, result.reason);
  });
  const failed = results.filter((result) => result.status === "rejected").length;
  return { checked: submitted.length, deleted: expired.length - failed, failed };
}

/**
 * The daily job (/api/cron/retention): Settings > Organisation's retention, read strictly, then the
 * deletes. An unreadable store or an invalid document aborts the run before anything is deleted; the cron runner logs why.
 */
export async function runRecordingRetention(deps: RetentionDeps, settings: SettingsRepository): Promise<RetentionResult> {
  let months: number | null;
  try {
    months = (await readOrganisationStrictly(settings)).retentionMonths;
  } catch (error: unknown) {
    throw new Error("Settings > Organisation could not be read, so no recording was deleted", { cause: error });
  }
  return deleteExpiredRecordings(deps, months);
}
