/**
 * Cuts and transcribes one walkthrough into its transcript record. Idempotent per walkthrough
 * version: the trigger after the walkthrough does it once; a redo by hand replaces the record.
 */
import { randomUUID } from "node:crypto";
import type { Challenge } from "../challenges/schema.ts";
import type { ChallengeCatalog } from "../challenges/store.ts";
import { hasStatus, type InviteIn } from "../invite/schema.ts";
import { logError } from "../log.ts";
import { describeOpenAiError } from "../model-access/openai.ts";
import { walkthroughVersionOf } from "../review/identity.ts";
import type { InviteRepository } from "../storage/invite-repository.ts";
import type { MediaStore } from "../storage/media-store.ts";
import type { TranscriptRepository } from "../storage/transcript-repository.ts";
import type { ClipCutter } from "../transcription/clips.ts";
import { MediaToolError } from "../transcription/ffmpeg.ts";
import type { TranscriptRecord } from "../transcription/record.ts";
import { type Summarizer, summarizeAnswers } from "../transcription/summaries.ts";
import { AudioClipMissingError, transcribeAnswers } from "../transcription/transcribe-answers.ts";
import type { Transcriber } from "../transcription/transcriber.ts";
import { questionsOf } from "../walkthrough/questions.ts";
import { attempt, tokenHint } from "./common.ts";
import { InviteNotFoundError, UserFacingError } from "./errors.ts";

/** A transcription claim older than this belongs to a crashed run and may be taken over. */
export const TRANSCRIPTION_STALE_MS = 30 * 60_000;
/** Automatic tries per walkthrough version (the trigger, then cron retries); a redo by hand starts over. */
export const MAX_AUTO_ATTEMPTS = 3;
const UNEXPECTED_FAILURE = "Transcription failed unexpectedly. Check the server log, then transcribe again.";

export interface TranscriptionDeps {
  readonly invites: InviteRepository;
  readonly challenges: ChallengeCatalog;
  readonly transcripts: TranscriptRepository;
  readonly media: MediaStore;
  readonly clips: ClipCutter;
  readonly transcriber: Transcriber;
  /** Writes the "A:" summary of each answer once it is transcribed; without one the page shows the transcript's first sentences. */
  readonly summarizer?: Summarizer;
  readonly now: () => Date;
  readonly newRunId?: () => string;
}

/** auto: once per walkthrough version (the trigger after the walkthrough). force: again, replacing the record. */
export type TranscribeMode = "auto" | "force";

export interface TranscribeOutcome {
  /** False when the stored record already covers this walkthrough (or another run holds it). */
  readonly ran: boolean;
  readonly record: TranscriptRecord;
}

export class NotTranscribableError extends UserFacingError {
  name = "NotTranscribableError";
}

/** The automatic trigger does a version once; it retries only failed or crashed runs. */
export function needsTranscription(current: TranscriptRecord | null, version: string, now: Date): boolean {
  if (current === null || current.walkthroughVersion !== version) return true;
  if (current.status === "transcribing") return now.getTime() - Date.parse(current.startedAt) >= TRANSCRIPTION_STALE_MS;
  return current.status === "failed";
}

async function transcribableInvite(deps: TranscriptionDeps, token: string): Promise<InviteIn<"submitted">> {
  const invite = await deps.invites.findByToken(token);
  if (invite === null) throw new InviteNotFoundError();
  if (!hasStatus(invite, "submitted") || invite.state.walkthrough === null) {
    throw new NotTranscribableError("This candidate has not recorded the video walkthrough yet.");
  }
  return invite;
}

export const attemptOf = (record: TranscriptRecord): number => record.attempt ?? 1;

/** The try a new run is: the next one for the same walkthrough version, else the first. */
function nextAttempt(current: TranscriptRecord | null, version: string, mode: TranscribeMode): number {
  if (mode === "force" || current === null || current.walkthroughVersion !== version) return 1;
  return attemptOf(current) + 1;
}

function newClaim(deps: TranscriptionDeps, invite: InviteIn<"submitted">, attempt: number): TranscriptRecord {
  return {
    token: invite.token,
    walkthroughVersion: walkthroughVersionOf(invite),
    runId: (deps.newRunId ?? randomUUID)(),
    attempt,
    status: "transcribing",
    startedAt: deps.now().toISOString(),
    finishedAt: null,
    error: null,
    model: deps.transcriber.modelId,
    questions: [],
  };
}

/** Errors whose message is written for reviewers; everything else gets a generic line. */
export function reviewerMessage(error: unknown): string {
  const known = [UserFacingError, MediaToolError, AudioClipMissingError];
  if (known.some((type) => error instanceof type)) return (error as Error).message;
  return describeOpenAiError(error) ?? UNEXPECTED_FAILURE;
}

/** Saves a run's state; when a newer run took the record over, returns what that one stored. */
async function save(deps: TranscriptionDeps, next: TranscriptRecord): Promise<{ readonly owned: boolean; readonly record: TranscriptRecord }> {
  if (await deps.transcripts.finish(next)) return { owned: true, record: next };
  return { owned: false, record: (await deps.transcripts.get(next.token)) ?? next };
}

function failedRecord(deps: TranscriptionDeps, record: TranscriptRecord, error: unknown): TranscriptRecord {
  logError(`Transcribe walkthrough of invite ${tokenHint(record.token)}`, error);
  return { ...record, status: "failed", finishedAt: deps.now().toISOString(), error: reviewerMessage(error) };
}

async function run(deps: TranscriptionDeps, invite: InviteIn<"submitted">, challenge: Challenge, claimed: TranscriptRecord): Promise<TranscriptRecord> {
  // The questions this walkthrough asked, not the assessment's current list: answers are cut and summarised by index.
  const questions = questionsOf(invite, challenge);
  const cut = await attempt(() => deps.clips.cut(invite.token, invite.state.walkthrough, questions.length));
  if (!cut.ok) return (await save(deps, failedRecord(deps, claimed, cut.error))).record;
  // Saved before transcribing: the clips play on the review page even if the transcriber fails.
  const progress = await save(deps, { ...claimed, questions: [...cut.value] });
  if (!progress.owned) return progress.record;
  const transcribed = await attempt(() => transcribeAnswers(deps.transcriber, deps.media, cut.value, challenge.transcriptionHint));
  if (!transcribed.ok) return (await save(deps, failedRecord(deps, progress.record, transcribed.error))).record;
  // Summaries never fail the run: an answer without one shows its transcript's first sentences.
  const summarized = deps.summarizer === undefined ? transcribed.value : await summarizeAnswers(deps.summarizer, transcribed.value, questions, challenge.transcriptionHint);
  const done = { ...progress.record, status: "ready" as const, finishedAt: deps.now().toISOString(), questions: [...summarized] };
  return (await save(deps, done)).record;
}

/** Transcribes the walkthrough behind `token`. Throws only for unknown invites and missing walkthroughs. */
export async function transcribeWalkthrough(deps: TranscriptionDeps, token: string, mode: TranscribeMode): Promise<TranscribeOutcome> {
  const invite = await transcribableInvite(deps, token);
  // Resolved before the claim: an invite of an unknown challenge fails here, without holding the record.
  const challenge = await deps.challenges.get(invite.challengeId);
  const version = walkthroughVersionOf(invite);
  const claimed = newClaim(deps, invite, nextAttempt(await deps.transcripts.get(token), version, mode));
  const canReplace = mode === "force" ? () => true : (current: TranscriptRecord | null) => needsTranscription(current, claimed.walkthroughVersion, deps.now());
  if (!(await deps.transcripts.claim(claimed, canReplace))) {
    const current = await deps.transcripts.get(token);
    if (current === null) throw new Error(`Transcript of invite ${tokenHint(token)} vanished while claiming it`);
    return { ran: false, record: current };
  }
  return { ran: true, record: await run(deps, invite, challenge, claimed) };
}
