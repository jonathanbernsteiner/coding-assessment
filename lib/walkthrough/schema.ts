import { z } from "zod";
import { MAX_QUESTIONS } from "../challenges/schema.ts";

/** The two recordings of every take: screen with microphone audio, and the camera on its own. */
export const RECORDING_TRACKS = ["screen", "camera"] as const;
export type RecordingTrack = (typeof RECORDING_TRACKS)[number];

/**
 * A question leaves the screen by Next (or Finish recording), by running out of time, by
 * Previous, or by a reload or crash mid answer.
 */
export const END_REASONS = ["next", "time_up", "previous", "interrupted"] as const;
export type EndReason = (typeof END_REASONS)[number];
/** What the record page reports; "interrupted" is only ever set by the server. */
const REPORTED_END_REASONS = ["next", "time_up", "previous"] as const;

const MAX_MIME_TYPE_LENGTH = 120;
/** Twelve hours in milliseconds: far beyond any take, small enough to catch garbage. */
const MAX_OFFSET_MS = 12 * 60 * 60 * 1_000;
/** Times a question can come on screen in one walkthrough (Previous and Next add one each): far beyond real use. */
export const MAX_VISITS = 500;

const isoDate = z.iso.datetime();
const mimeTypeSchema = z
  .string()
  .max(MAX_MIME_TYPE_LENGTH)
  .regex(/^video\/[a-z0-9.+-]+(;[a-z0-9=.,+ -]*)?$/i, "Not a video MIME type");
/** Milliseconds since the take's recording started: where to cut the video. */
const offsetSchema = z.number().int().nonnegative().max(MAX_OFFSET_MS);
const takeNumberSchema = z.number().int().positive();
/** Bounded by the most any challenge may ask; the challenge's own count is checked in progress.ts. */
const questionIndexSchema = z.number().int().nonnegative().max(MAX_QUESTIONS - 1);

const takeSchema = z.object({
  number: takeNumberSchema,
  /** Picked by the browser, so a retried start never opens a second take. */
  clientId: z.uuid(),
  startedAt: isoDate,
  mimeTypes: z.object({ screen: mimeTypeSchema, camera: mimeTypeSchema }),
});
export type Take = z.infer<typeof takeSchema>;

const askedQuestionSchema = z.object({
  index: questionIndexSchema,
  take: takeNumberSchema,
  shownAtMs: offsetSchema,
  answerStartedAtMs: offsetSchema.nullable(),
  /** Null while on screen, and for an interrupted answer: it then ends where its take's video ends. */
  endedAtMs: offsetSchema.nullable(),
  endReason: z.enum(END_REASONS).nullable(),
});
export type AskedQuestion = z.infer<typeof askedQuestionSchema>;

export const walkthroughSchema = z.object({
  status: z.enum(["recording", "submitted"]),
  /** When the first take started. Retention counts from here. */
  recordedAt: isoDate,
  submittedAt: isoDate.nullable(),
  takes: z.array(takeSchema),
  /**
   * Every time a question was on screen, in the order they came. A question appears again when the
   * candidate went back to it with Previous; its answer is every one of its entries with an answer start.
   */
  questions: z.array(askedQuestionSchema).max(MAX_VISITS),
  /** Set once retention deleted the video files; the offsets stay. */
  recordingDeletedAt: isoDate.nullable(),
});
export type Walkthrough = z.infer<typeof walkthroughSchema>;

const questionRef = { take: takeNumberSchema, index: questionIndexSchema, atMs: offsetSchema };

/** What the record page reports, one event at a time, in order. */
export const walkthroughEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("start_take"), clientId: z.uuid(), mimeTypes: takeSchema.shape.mimeTypes }),
  z.object({ type: z.literal("question_shown"), ...questionRef }),
  z.object({ type: z.literal("answer_started"), ...questionRef }),
  z.object({ type: z.literal("question_ended"), ...questionRef, reason: z.enum(REPORTED_END_REASONS) }),
  z.object({ type: z.literal("complete") }),
]);
export type WalkthroughEvent = z.infer<typeof walkthroughEventSchema>;
export type QuestionEvent = Extract<WalkthroughEvent, { take: number }>;

/** Where a walkthrough stands, as the record page needs it to start or resume. */
export interface WalkthroughProgress {
  readonly status: "not_started" | Walkthrough["status"];
  /** The take recording now; null before the first one. */
  readonly take: number | null;
  /** The question to show next: the first one whose answer never started. */
  readonly nextIndex: number;
}

const MAX_CHUNK_SEQ = 1_000_000;

/** The query of a chunk upload: which take, which recording, which piece. */
export const chunkParamsSchema = z.object({
  take: z.coerce.number().int().positive(),
  track: z.enum(RECORDING_TRACKS),
  seq: z.coerce.number().int().nonnegative().max(MAX_CHUNK_SEQ),
});
export type ChunkParams = z.infer<typeof chunkParamsSchema>;
