import type { Invite } from "../invite/schema.ts";
import { ALL_INVITE_STATUSES } from "../invite/stage.ts";
import { buildTestRun, isExpiredTestRun } from "../invite/test-run.ts";
import { logError } from "../log.ts";
import type { Stores } from "../storage/stores.ts";
import { tokenHint } from "./common.ts";

export type TestRunDeps = Pick<Stores, "invites" | "challenges"> & { readonly now: () => Date };
export type TestRunCleanupDeps = Pick<Stores, "invites" | "artifacts" | "recordings" | "media" | "transcripts"> & { readonly now: () => Date };

export interface TestRunCleanup {
  readonly checked: number;
  readonly deleted: number;
  readonly failed: number;
}

/** Test runs: stores a test invite to the challenge. Throws for an unknown challenge. */
export async function createTestRun(deps: TestRunDeps, challengeId: string): Promise<Invite> {
  const invite = buildTestRun(await deps.challenges.get(challengeId), deps.now());
  await deps.invites.create(invite);
  return invite;
}

/** Files first and the invite last: a run that fails half way leaves the invite, and the next run retries. */
async function deleteTestRun(deps: TestRunCleanupDeps, token: string): Promise<void> {
  await Promise.all([deps.recordings.deleteRecording(token), deps.media.deleteAll(token), deps.artifacts.deleteAll(token)]);
  await deps.transcripts.delete(token);
  await deps.invites.delete(token);
}

/**
 * Deletes every test run older than TEST_RUN_LIFETIME_HOURS with everything stored for it:
 * submission files, recording, clips, transcript, invite. Runs hourly from /api/cron/test-runs
 * (vercel.json). One failure does not stop the rest. Candidate invites are never touched.
 */
export async function deleteExpiredTestRuns(deps: TestRunCleanupDeps): Promise<TestRunCleanup> {
  const now = deps.now();
  const invites = await deps.invites.listByStatus(ALL_INVITE_STATUSES);
  const expired = invites.filter((invite) => isExpiredTestRun(invite, now));
  const results = await Promise.allSettled(expired.map((invite) => deleteTestRun(deps, invite.token)));
  results.forEach((result, index) => {
    if (result.status === "rejected") logError(`Delete test run ${tokenHint(expired[index].token)}`, result.reason);
  });
  const failed = results.filter((result) => result.status === "rejected").length;
  return { checked: invites.length, deleted: expired.length - failed, failed };
}
