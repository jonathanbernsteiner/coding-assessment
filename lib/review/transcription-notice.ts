/** What the review page says about the transcription of a walkthrough, in words reviewers can act on. Pure. */
import { hasStatus, type Invite } from "../invite/schema.ts";
import { retryAction } from "../services/transcription-sweep.ts";
import { TRANSCRIPTION_STALE_MS } from "../services/transcription.ts";
import type { TranscriptRecord } from "../transcription/record.ts";
import { formatSubmitted } from "../walkthrough/submitted.ts";
import { walkthroughVersionOf } from "./identity.ts";

/**
 * transcribing: a run is on it. stalled: a run holds the record but has not finished for too long
 * (the job never ran, or was cut off): Retry runs it again. retrying: it failed and the transcription
 * cron runs it again. failed: only Retry does.
 */
export type TranscriptionNotice = "transcribing" | "stalled" | "retrying" | "failed";

export const TRANSCRIPTION_NOTICE_TEXT: Readonly<Record<TranscriptionNotice, string>> = {
  transcribing: "Cutting and transcribing the answers. This page updates by itself.",
  stalled: "The transcription started but has not finished. Retry runs it again.",
  retrying: "Transcription failed, retrying automatically. This page updates by itself.",
  failed: "Transcription failed. Retry to run it again.",
};

export const TRANSCRIPTION_NOTICE_LINES = {
  since: (when: string) => `Started ${when}.`,
  reason: (why: string) => `Reason: ${why}`,
} as const;

/** The notice with its facts: since when, and why it failed when it did. */
export interface TranscriptionNoticeView {
  readonly kind: TranscriptionNotice;
  /** "Oct 25, 2026 at 2:14 AM PDT": when the run started. */
  readonly since: string;
  readonly reason: string | null;
  /** Retry makes sense: nothing is going to happen by itself. */
  readonly canRetry: boolean;
}

const isStalled = (record: TranscriptRecord, now: Date) => now.getTime() - Date.parse(record.startedAt) >= TRANSCRIPTION_STALE_MS;

/** Null when there is nothing to say: no run yet, or the transcripts are ready. */
export function transcriptionNotice(invite: Invite, record: TranscriptRecord | null, now: Date): TranscriptionNotice | null {
  if (record === null || record.status === "ready") return null;
  if (record.status === "transcribing") return isStalled(record, now) ? "stalled" : "transcribing";
  if (!hasStatus(invite, "submitted")) return "failed";
  return retryAction(record, walkthroughVersionOf(invite), now) === "run" ? "retrying" : "failed";
}

export function transcriptionNoticeView(invite: Invite, record: TranscriptRecord | null, now: Date): TranscriptionNoticeView | null {
  const kind = transcriptionNotice(invite, record, now);
  if (kind === null || record === null) return null;
  return { kind, since: formatSubmitted(new Date(record.startedAt)), reason: record.error, canRetry: kind !== "transcribing" };
}
