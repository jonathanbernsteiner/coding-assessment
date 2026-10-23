/** What the review page says about the transcription of a walkthrough, in words reviewers can act on. Pure. */
import { hasStatus, type Invite } from "../invite/schema.ts";
import { retryAction } from "../services/transcription-sweep.ts";
import type { TranscriptRecord } from "../transcription/record.ts";
import { walkthroughVersionOf } from "./identity.ts";

/** transcribing: a run is on it. retrying: it failed and the transcription cron runs it again. failed: only Retry does. */
export type TranscriptionNotice = "transcribing" | "retrying" | "failed";

export const TRANSCRIPTION_NOTICE_TEXT: Readonly<Record<TranscriptionNotice, string>> = {
  transcribing: "Cutting and transcribing the answers. This page updates by itself.",
  retrying: "Transcription failed, retrying automatically. This page updates by itself.",
  failed: "Transcription failed. Retry to run it again.",
};

/** Null when there is nothing to say: no run yet, or the transcripts are ready. */
export function transcriptionNotice(invite: Invite, record: TranscriptRecord | null, now: Date): TranscriptionNotice | null {
  if (record === null || record.status === "ready") return null;
  if (record.status === "transcribing") return "transcribing";
  if (!hasStatus(invite, "submitted")) return "failed";
  return retryAction(record, walkthroughVersionOf(invite), now) === "run" ? "retrying" : "failed";
}
