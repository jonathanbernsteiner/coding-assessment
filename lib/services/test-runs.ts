/**
 * "Test runs" test runs: invites flagged as test, made by a reviewer under their own email, named
 * "<reviewer> #n". Never on the board, in Submissions or in the counts (lib/admin/find.ts isListed);
 * deleted with everything stored for them 24 hours after they were made (cron), or from the table;
 * End run stops one early and keeps its row and report.
 */
import { hasQuestions } from "../challenges/schema.ts";
import { nextRunName } from "../challenges/test-run-rows.ts";
import { hasStatus, type Invite } from "../invite/schema.ts";
import { ALL_INVITE_STATUSES } from "../invite/stage.ts";
import { buildTestRun, isExpiredTestRun, TEST_RUN_EMAIL, TEST_RUN_NAME } from "../invite/test-run.ts";
import { logError } from "../log.ts";
import type { Stores } from "../storage/stores.ts";
import type { Actor } from "../team/schema.ts";
import { tokenHint } from "./common.ts";
import type { Deps } from "./deps.ts";

export type TestRunDeps = Pick<Stores, "invites" | "challenges"> & { readonly now: () => Date };
export type TestRunCleanupDeps = Pick<Stores, "invites" | "artifacts" | "recordings" | "media" | "transcripts" | "aiPrompts"> & { readonly now: () => Date };

/** Who runs: a team member under their own name and email; the shared login as "Test run". */
export interface TestRunner {
  readonly name: string;
  readonly email: string;
}

const SHARED_RUNNER: TestRunner = { name: TEST_RUN_NAME, email: TEST_RUN_EMAIL };

export function testRunnerOf(actor: Actor): TestRunner {
  return actor.kind === "member" ? { name: actor.member.name, email: actor.member.email } : SHARED_RUNNER;
}

export class NoQuestionsError extends Error {
  name = "NoQuestionsError";
}

export const NO_QUESTIONS_MESSAGE = "Add at least one question under Setup first.";

export interface TestRunCleanup {
  readonly checked: number;
  readonly deleted: number;
  readonly failed: number;
}

/** The runner's test runs of the challenge, as stored. */
export async function listTestRuns(invites: Pick<Stores["invites"], "listByEmail">, challengeId: string, runner: TestRunner): Promise<readonly Invite[]> {
  return (await invites.listByEmail(runner.email)).filter((invite) => invite.isTest && invite.challengeId === challengeId);
}

/** Test runs: stores a test invite to the challenge for the runner. Throws for an unknown challenge or one without questions. */
export async function createTestRun(deps: TestRunDeps, challengeId: string, runner: TestRunner = SHARED_RUNNER): Promise<Invite> {
  const challenge = await deps.challenges.get(challengeId);
  if (!hasQuestions(challenge)) throw new NoQuestionsError(NO_QUESTIONS_MESSAGE);
  const existing = await listTestRuns(deps.invites, challengeId, runner);
  const invite = buildTestRun(challenge, deps.now(), { name: nextRunName(runner.name, existing), email: runner.email });
  await deps.invites.create(invite);
  return invite;
}

/** The pencil on a run's name. False when the run changed in the meantime or is not a test run. */
export async function renameTestRun(invites: Stores["invites"], token: string, expectedVersion: number, name: string): Promise<boolean> {
  const invite = await invites.findByToken(token);
  if (invite === null || !invite.isTest || invite.version !== expectedVersion) return false;
  return invites.save({ ...invite, name, version: invite.version + 1 }, expectedVersion);
}

/** Files first and the invite last: a run that fails half way leaves the invite, and the next run retries. */
async function deleteTestRun(deps: TestRunCleanupDeps, token: string): Promise<void> {
  await Promise.all([deps.recordings.deleteRecording(token), deps.media.deleteAll(token), deps.artifacts.deleteAll(token)]);
  await Promise.all([deps.transcripts.delete(token), deps.aiPrompts.delete(token)]);
  await deps.invites.delete(token);
}

/** The trash icon: only a test run is ever deleted this way. False when the token is no test run. */
export async function deleteTestRunByHand(deps: TestRunCleanupDeps, token: string): Promise<boolean> {
  const invite = await deps.invites.findByToken(token);
  if (invite === null || !invite.isTest) return false;
  await deleteTestRun(deps, token);
  return true;
}

/**
 * Deletes every test run older than TEST_RUN_LIFETIME_HOURS with everything stored for it:
 * submission files, recording, clips, transcript, AI prompts, invite. Runs hourly from /api/cron/test-runs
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

/** Why an ended run's link stops working: stored as its withdrawal reason. */
export const TEST_RUN_ENDED_REASON = "Test run ended from Test runs.";

export type EndTestRunDeps = Pick<Deps, "invites" | "workspaces" | "now">;

/**
 * End run: the candidate link stops working,
 * the workspace stops at once, and the row and its report stay ("Ended"). False when the token is no
 * test run or someone changed it meanwhile; ending an ended run changes nothing.
 */
export async function endTestRun(deps: EndTestRunDeps, token: string): Promise<boolean> {
  const invite = await deps.invites.findByToken(token);
  if (invite === null || !invite.isTest) return false;
  if (invite.withdrawn !== null) return true;
  const ended: Invite = { ...invite, version: invite.version + 1, withdrawn: { at: deps.now().toISOString(), reason: TEST_RUN_ENDED_REASON } };
  if (!(await deps.invites.save(ended, invite.version))) return false;
  if (hasStatus(invite, "active") && invite.state.workspace !== null) {
    const sandboxId = invite.state.workspace.sandboxId;
    await deps.workspaces.stop(sandboxId).catch((error: unknown) => logError(`Stop sandbox ${sandboxId} after End run of ${tokenHint(token)}`, error));
  }
  return true;
}
