/**
 * For a cron: catches transcriptions the trigger after the walkthrough never finished (the
 * function was cut off, a provider error) and retries them, a few times per walkthrough version.
 * Starts at most one run per sweep, so one sweep fits in one function's time limit.
 */
import { hasStatus, type InviteIn } from "../invite/schema.ts";
import { logError } from "../log.ts";
import { walkthroughVersionOf } from "../review/identity.ts";
import type { TranscriptRecord } from "../transcription/record.ts";
import { tokenHint } from "./common.ts";
import { MAX_AUTO_ATTEMPTS, retryAction } from "./transcription-policy.ts";
import { type TranscriptionDeps, transcribeWalkthrough } from "./transcription.ts";

export { type RetryAction, retryAction } from "./transcription-policy.ts";

export const GAVE_UP_MESSAGE = `Transcription did not finish after ${MAX_AUTO_ATTEMPTS} tries, each cut off by a time limit.`;

export interface TranscriptionSweepResult {
  readonly checked: number;
  /** Start of the token of the walkthrough this sweep transcribed, if any. */
  readonly ran: string | null;
  readonly gaveUp: number;
}

async function finishedWalkthroughs(deps: TranscriptionDeps): Promise<readonly InviteIn<"submitted">[]> {
  const submitted = await deps.invites.listByStatus(["submitted"]);
  return submitted.filter((invite): invite is InviteIn<"submitted"> => hasStatus(invite, "submitted") && invite.state.walkthrough?.status === "submitted");
}

async function giveUp(deps: TranscriptionDeps, record: TranscriptRecord): Promise<void> {
  await deps.transcripts.finish({ ...record, status: "failed", finishedAt: deps.now().toISOString(), error: GAVE_UP_MESSAGE });
}

export async function sweepTranscriptions(deps: TranscriptionDeps): Promise<TranscriptionSweepResult> {
  const [invites, records] = await Promise.all([finishedWalkthroughs(deps), deps.transcripts.list()]);
  const byToken = new Map(records.map((record) => [record.token, record]));
  const now = deps.now();
  const actions = invites.map((invite) => ({ invite, record: byToken.get(invite.token) ?? null, action: retryAction(byToken.get(invite.token) ?? null, walkthroughVersionOf(invite), now) }));

  const stuck = actions.flatMap(({ record, action }) => (action === "give_up" && record !== null ? [record] : []));
  const given = await Promise.allSettled(stuck.map((record) => giveUp(deps, record)));
  given.forEach((result, index) => {
    if (result.status === "rejected") logError(`Give up transcription of invite ${tokenHint(stuck[index]?.token ?? "")}`, result.reason);
  });

  const next = actions.find(({ action }) => action === "run");
  if (next !== undefined) await transcribeWalkthrough(deps, next.invite.token, "auto");
  return { checked: invites.length, ran: next === undefined ? null : tokenHint(next.invite.token), gaveUp: given.filter((r) => r.status === "fulfilled").length };
}
