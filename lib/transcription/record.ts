import { z } from "zod";
import { inviteTokenSchema } from "../invite/schema.ts";
import { QUESTION_COUNT } from "../walkthrough/questions.ts";
import { questionTranscriptSchema } from "./types.ts";

export const WALKTHROUGH_VERSION_PATTERN = /^[0-9a-f]{16}$/;

/** transcribing: a run holds the record. ready: every answer done. failed: the run stopped, `error` says why. */
export const TRANSCRIPT_RECORD_STATUSES = ["transcribing", "ready", "failed"] as const;
export type TranscriptRecordStatus = (typeof TRANSCRIPT_RECORD_STATUSES)[number];

const isoDate = z.iso.datetime();

/** The clips and transcripts of one invite's walkthrough. One per invite; a redo replaces it. */
export const transcriptRecordSchema = z.object({
  token: inviteTokenSchema,
  /** Fingerprint of the walkthrough this was made from (review/identity.ts). */
  walkthroughVersion: z.string().regex(WALKTHROUGH_VERSION_PATTERN),
  /** The run that owns this record; only that run may save its outcome. */
  runId: z.uuid(),
  /** Which automatic try this run is for its walkthrough version (1 when missing, as in older records). */
  attempt: z.number().int().positive().optional(),
  status: z.enum(TRANSCRIPT_RECORD_STATUSES),
  startedAt: isoDate,
  finishedAt: isoDate.nullable(),
  /** Why the run failed, in words a reviewer can act on; null otherwise. */
  error: z.string().nullable(),
  model: z.string().min(1),
  questions: z.array(questionTranscriptSchema).max(QUESTION_COUNT),
});
export type TranscriptRecord = z.infer<typeof transcriptRecordSchema>;
