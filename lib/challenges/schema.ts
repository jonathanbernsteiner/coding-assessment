/** What a challenge folder's challenge.json may hold (challenges/README.md). Pure, no Node imports. */
import { z } from "zod";

/** The id names the folder, the repo folder in the sandbox and the snapshot env variable. */
export const CHALLENGE_ID_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const MAX_ID_LENGTH = 40;
const MAX_LABEL_LENGTH = 80;
/** A workspace sandbox lives the time limit plus 5 minutes, and Vercel Hobby stops sandboxes at 45. */
export const MAX_TIME_LIMIT_MINUTES = 40;
const MAX_DEADLINE_DAYS = 60;
const MAX_READ_SECONDS = 120;
/** Ten minutes per answer, the same ceiling as the walkthrough env overrides. */
export const MAX_ANSWER_SECONDS = 600;
/** Upper bound for the stored walkthrough and transcript schemas; far beyond a real challenge. */
export const MAX_QUESTIONS = 20;
/** whisper-1 reads only the last 224 tokens of its prompt: about 900 characters. */
const MAX_HINT_LENGTH = 900;
const MAX_QUESTION_LENGTH = 2_000;

export const challengeIdSchema = z
  .string()
  .max(MAX_ID_LENGTH)
  .regex(CHALLENGE_ID_PATTERN, "A challenge id is lower case letters, digits and single dashes, starting with a letter");

/** A path inside starter/, with forward slashes, that never leaves it. */
const repoPathSchema = z
  .string()
  .min(1)
  .refine((path) => !path.startsWith("/") && !path.includes("\\"), "Use a relative path with forward slashes")
  .refine((path) => !path.split("/").some((segment) => segment === "" || segment === "." || segment === ".."), "The path must stay inside starter/");

const questionSchema = z
  .object({
    text: z.string().trim().min(1).max(MAX_QUESTION_LENGTH),
    answerSeconds: z.number().int().positive().max(MAX_ANSWER_SECONDS),
  })
  .strict();

export const challengeSettingsSchema = z
  .object({
    id: challengeIdSchema,
    /** "Library Loans": the candidate pages, dashboard card, board chip and feedback subject. */
    title: z.string().trim().min(1).max(MAX_LABEL_LENGTH),
    /** The role the challenge hires for, on the company invite page. */
    role: z.string().trim().min(1).max(MAX_LABEL_LENGTH),
    /** Who wrote the challenge: "Created by" on the Challenges page. */
    createdBy: z.string().trim().min(1).max(MAX_LABEL_LENGTH),
    timeLimitMinutes: z.number().int().positive().max(MAX_TIME_LIMIT_MINUTES),
    /** The invite deadline: 11:59 PM PT this many days after the invite. */
    deadlineDays: z.number().int().positive().max(MAX_DEADLINE_DAYS),
    /** Time to read each question before its answer time starts. */
    readSeconds: z.number().int().positive().max(MAX_READ_SECONDS),
    /** The file the walkthrough IDE opens first, relative to starter/. */
    readme: repoPathSchema,
    /** Context and terms for the transcriber, so it does not mishear them. */
    transcriptionHint: z.string().trim().min(1).max(MAX_HINT_LENGTH),
    questions: z.array(questionSchema).min(1).max(MAX_QUESTIONS),
  })
  .strict();

export type Challenge = Readonly<z.infer<typeof challengeSettingsSchema>>;
export type ChallengeQuestion = Challenge["questions"][number];

/** What the invite dialog offers. */
export interface ChallengeChoice {
  readonly id: string;
  readonly title: string;
}
