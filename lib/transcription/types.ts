import { z } from "zod";
import { MAX_QUESTIONS } from "../challenges/schema.ts";
import { END_REASONS } from "../walkthrough/schema.ts";

const count = z.number().int().nonnegative();

/** A stretch of speech, in seconds since the answer (and its clip) started. */
export const transcriptSegmentSchema = z.object({
  startSeconds: z.number().nonnegative(),
  endSeconds: z.number().nonnegative(),
  text: z.string(),
});
export type TranscriptSegment = z.infer<typeof transcriptSegmentSchema>;

const mediaRefSchema = z.object({ key: z.string().min(1), bytes: count });

/** The files cut for one answer. Null where a track was not recorded or could not be cut. */
const answerClipsSchema = z.object({
  /** Screen with the microphone, H.264/AAC MP4. */
  screen: mediaRefSchema.nullable(),
  /** Camera without sound, played alongside the screen. */
  camera: mediaRefSchema.nullable(),
  /** The microphone alone, small MP3 for the transcriber. */
  audio: mediaRefSchema.nullable(),
});
export type AnswerClips = z.infer<typeof answerClipsSchema>;

export const NO_CLIPS: AnswerClips = { screen: null, camera: null, audio: null };

/**
 * pending: clips cut, transcript still to come. transcribed: speech found and transcribed.
 * silent: the answer ran but nothing was said. no_microphone: the recording holds no microphone
 * at all, no sound track or only digital silence. not_answered: the answer never started.
 * failed: the recording of this answer could not be cut (see error).
 */
const TRANSCRIPT_STATUSES = ["pending", "transcribed", "silent", "no_microphone", "not_answered", "failed"] as const;

/**
 * One video answer as the review page shows it. Older records also hold an AI
 * `summary` per answer; parsing drops it (unknown keys are stripped), so it never shows again: one
 * put words in a candidate's mouth that the transcript does not hold.
 */
export const questionTranscriptSchema = z.object({
  /** 1-based, as the candidate saw it ("Question 3 of 7"). */
  question: z.number().int().min(1).max(MAX_QUESTIONS),
  status: z.enum(TRANSCRIPT_STATUSES),
  /** Where the answer sits in the recording: take number and offsets in milliseconds. */
  take: z.number().int().positive().nullable(),
  startMs: count.nullable(),
  /** Null when the answer ran to the end of its take (a reload or crash mid answer). */
  endMs: count.nullable(),
  endReason: z.enum(END_REASONS).nullable(),
  durationSeconds: z.number().nonnegative().nullable(),
  clips: answerClipsSchema,
  text: z.string(),
  segments: z.array(transcriptSegmentSchema),
  /** Why this answer could not be cut; null otherwise. Shown to reviewers. */
  error: z.string().nullable(),
});
export type QuestionTranscript = z.infer<typeof questionTranscriptSchema>;
