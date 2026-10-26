"use server";

import { z } from "zod";
import { ADMIN_MESSAGES } from "../../../../lib/admin/errors.ts";
import { CHALLENGE_MESSAGES, challengeIdInput as idInput, changeChallenge, type ChallengeResult } from "../../../../lib/challenges/change.ts";
import { hasCandidateInvites } from "../../../../lib/challenges/catalog.ts";
import { describeChallengeChange } from "../../../../lib/challenges/change-log.ts";
import { UnknownChallengeError } from "../../../../lib/challenges/registry.ts";
import { type Challenge, challengeFormSchemaFor } from "../../../../lib/challenges/schema.ts";
import { ALL_INVITE_STATUSES } from "../../../../lib/invite/stage.ts";
import { candidateLink } from "../../../../lib/invite/new-invite.ts";
import { inviteSchema, inviteTokenSchema } from "../../../../lib/invite/schema.ts";
import { logError, logInfo } from "../../../../lib/log.ts";
import { loadConfig } from "../../../../lib/config.ts";
import { requestOrigin } from "../../../../lib/server/request-origin.ts";
import { currentReviewer } from "../../../../lib/server/current-reviewer.ts";
import { currentActor, hasReviewerSession } from "../../../../lib/server/reviewer-session.ts";
import { queueSnapshot } from "../../../../lib/services/snapshot-job.ts";
import { appContext } from "../../../../lib/server/app-context.ts";
import { createTestRun, deleteTestRunByHand, endTestRun, NoQuestionsError, renameTestRun, testRunnerOf } from "../../../../lib/services/test-runs.ts";
import { createStores } from "../../../../lib/storage/stores.ts";

export type TryItOutResult = { readonly ok: true; readonly link: string; readonly token: string } | { readonly ok: false; readonly message: string };
export type SaveChallengeResult = ChallengeResult;
export type RunResult = { readonly ok: true } | { readonly ok: false; readonly message: string };

const RUN_CHANGED = CHALLENGE_MESSAGES.runChanged;
const RUN_NAME_MESSAGE = CHALLENGE_MESSAGES.runName;
const versionInput = z.number(RUN_CHANGED).int(RUN_CHANGED).nonnegative(RUN_CHANGED);
const runNameInput = z.string(RUN_NAME_MESSAGE).pipe(inviteSchema.shape.name);

/** Start a run: a test invite of the signed-in reviewer, its candidate link for the browser to open in a new tab. */
export async function startTestRunAction(rawChallengeId: unknown): Promise<TryItOutResult> {
  const actor = await currentActor();
  if (actor === null) return { ok: false, message: ADMIN_MESSAGES.loggedOut };
  const challengeId = idInput.safeParse(rawChallengeId);
  if (!challengeId.success) return { ok: false, message: CHALLENGE_MESSAGES.unknown };
  try {
    const config = loadConfig();
    const { invites, challenges } = createStores(config.storage);
    const run = await createTestRun({ invites, challenges, now: () => new Date() }, challengeId.data, testRunnerOf(actor));
    return { ok: true, link: candidateLink(await requestOrigin(config.appBaseUrl), run.token), token: run.token };
  } catch (error: unknown) {
    if (error instanceof UnknownChallengeError) return { ok: false, message: CHALLENGE_MESSAGES.unknown };
    if (error instanceof NoQuestionsError) return { ok: false, message: error.message };
    logError("Start test run action", error);
    return { ok: false, message: ADMIN_MESSAGES.unexpected };
  }
}

/** The pencil on a run's name. */
export async function renameTestRunAction(rawToken: unknown, rawVersion: unknown, rawName: unknown): Promise<RunResult> {
  if (!(await hasReviewerSession())) return { ok: false, message: ADMIN_MESSAGES.loggedOut };
  const token = inviteTokenSchema.safeParse(rawToken);
  const version = versionInput.safeParse(rawVersion);
  if (!token.success || !version.success) return { ok: false, message: RUN_CHANGED };
  const name = runNameInput.safeParse(rawName);
  if (!name.success) return { ok: false, message: RUN_NAME_MESSAGE };
  try {
    const { invites } = createStores(loadConfig().storage);
    return (await renameTestRun(invites, token.data, version.data, name.data)) ? { ok: true } : { ok: false, message: RUN_CHANGED };
  } catch (error: unknown) {
    logError("Rename test run action", error);
    return { ok: false, message: ADMIN_MESSAGES.unexpected };
  }
}

/** The trash icon: the run and everything recorded for it go. */
export async function deleteTestRunAction(rawToken: unknown): Promise<RunResult> {
  if (!(await hasReviewerSession())) return { ok: false, message: ADMIN_MESSAGES.loggedOut };
  const token = inviteTokenSchema.safeParse(rawToken);
  if (!token.success) return { ok: false, message: RUN_CHANGED };
  try {
    const stores = createStores(loadConfig().storage);
    return (await deleteTestRunByHand({ ...stores, now: () => new Date() }, token.data)) ? { ok: true } : { ok: false, message: RUN_CHANGED };
  } catch (error: unknown) {
    logError("Delete test run action", error);
    return { ok: false, message: ADMIN_MESSAGES.unexpected };
  }
}

/** End run: the run's link stops working and its workspace stops; the row and its report stay. */
export async function endTestRunAction(rawToken: unknown): Promise<RunResult> {
  if (!(await hasReviewerSession())) return { ok: false, message: ADMIN_MESSAGES.loggedOut };
  const token = inviteTokenSchema.safeParse(rawToken);
  if (!token.success) return { ok: false, message: RUN_CHANGED };
  try {
    return (await endTestRun(appContext().deps, token.data)) ? { ok: true } : { ok: false, message: RUN_CHANGED };
  } catch (error: unknown) {
    logError("End test run action", error);
    return { ok: false, message: ADMIN_MESSAGES.unexpected };
  }
}

/** Retry on the "Image failed" chip: the snapshot job builds the image again on its next run. */
export async function retrySnapshotAction(rawChallengeId: unknown): Promise<RunResult> {
  if (!(await hasReviewerSession())) return { ok: false, message: ADMIN_MESSAGES.loggedOut };
  const challengeId = idInput.safeParse(rawChallengeId);
  if (!challengeId.success) return { ok: false, message: CHALLENGE_MESSAGES.unknown };
  try {
    const { challenges } = createStores(loadConfig().storage);
    const current = await challenges.get(challengeId.data);
    return (await queueSnapshot(challenges, current, new Date())) ? { ok: true } : { ok: false, message: CHALLENGE_MESSAGES.changed };
  } catch (error: unknown) {
    if (error instanceof UnknownChallengeError) return { ok: false, message: CHALLENGE_MESSAGES.unknown };
    logError("Retry snapshot action", error);
    return { ok: false, message: ADMIN_MESSAGES.unexpected };
  }
}

/** Whether candidates were invited to the challenge (test runs aside): its questions may then not go to zero. */
async function hasInvites(challengeId: string): Promise<boolean> {
  const { invites } = createStores(loadConfig().storage);
  return hasCandidateInvites(await invites.listByStatus(ALL_INVITE_STATUSES), challengeId);
}

/**
 * Setup, Save: replaces the challenge's clocks and questions, checked with the same limits
 * as a seed, only while nobody saved in between (version compared like an invite's). No questions is
 * refused once a candidate was invited. The change is written to the server log; new invites and
 * walkthroughs take the saved values.
 */
export async function saveChallengeConfigurationAction(rawChallengeId: unknown, rawVersion: unknown, rawForm: unknown): Promise<SaveChallengeResult> {
  if (!(await hasReviewerSession())) return { ok: false, message: ADMIN_MESSAGES.loggedOut };
  const challengeId = idInput.safeParse(rawChallengeId);
  if (!challengeId.success) return { ok: false, message: CHALLENGE_MESSAGES.unknown };
  let isInvited: boolean;
  try {
    isInvited = await hasInvites(challengeId.data);
  } catch (error: unknown) {
    logError("Read the invites before saving a challenge configuration", error);
    return { ok: false, message: ADMIN_MESSAGES.unexpected };
  }
  const form = challengeFormSchemaFor(isInvited).safeParse(rawForm);
  if (!form.success) return { ok: false, message: form.error.issues[0]?.message ?? CHALLENGE_MESSAGES.checkForm };
  const actor = await currentReviewer();
  return changeChallenge(rawChallengeId, rawVersion, (current): Challenge => {
    const next = { ...current, ...form.data };
    logInfo(describeChallengeChange(current, next, actor));
    return next;
  });
}
