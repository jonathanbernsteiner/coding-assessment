/**
 * When a transcription counts as stalled and how often it is tried, and what the sweep does about a
 * stored record. Pure, without the transcription stack (OpenAI, ffmpeg): the review page reads these
 * on every render, the service and the sweep run them (lib/services/transcription.ts, transcription-sweep.ts).
 */
import type { TranscriptRecord } from "../transcription/record.ts";

/** A transcription claim older than this belongs to a crashed run and may be taken over. */
export const TRANSCRIPTION_STALE_MS = 30 * 60_000;
/** Automatic tries per walkthrough version (the trigger, then cron retries); a redo by hand starts over. */
export const MAX_AUTO_ATTEMPTS = 3;

export const attemptOf = (record: TranscriptRecord): number => record.attempt ?? 1;

export type RetryAction = "run" | "give_up" | "skip";

const isStale = (record: TranscriptRecord, now: Date) => now.getTime() - Date.parse(record.startedAt) >= TRANSCRIPTION_STALE_MS;

/** What the sweep does for one finished walkthrough, given its stored record. Pure. */
export function retryAction(record: TranscriptRecord | null, version: string, now: Date): RetryAction {
  if (record === null || record.walkthroughVersion !== version) return "run";
  if (record.status === "ready") return "skip";
  if (record.status === "transcribing" && !isStale(record, now)) return "skip";
  if (attemptOf(record) < MAX_AUTO_ATTEMPTS) return "run";
  return record.status === "transcribing" ? "give_up" : "skip";
}
