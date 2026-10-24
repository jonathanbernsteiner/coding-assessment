/**
 * What a challenge record holds: the seed shape of challenges/<id>/challenge.json, the stored record
 * (seed plus version and updatedAt) and the Configuration form. Pure, no Node imports.
 */
import { z } from "zod";

/** The id names the folder, the repo folder in the sandbox and the snapshot env variable. */
export const CHALLENGE_ID_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const MAX_ID_LENGTH = 40;
const MAX_LABEL_LENGTH = 80;
/** A workspace sandbox lives the time limit plus 5 minutes, and Vercel Hobby stops sandboxes at 45. */
export const MIN_TIME_LIMIT_MINUTES = 1;
export const MAX_TIME_LIMIT_MINUTES = 40;
export const MIN_DEADLINE_DAYS = 1;
export const MAX_DEADLINE_DAYS = 60;
export const MIN_READ_SECONDS = 5;
export const MAX_READ_SECONDS = 60;
/** Half a minute to ten minutes per answer; the upper bound matches the walkthrough env overrides. */
export const MIN_ANSWER_SECONDS = 30;
export const MAX_ANSWER_SECONDS = 600;
/** How many questions a challenge may ask. */
export const MAX_CONFIGURED_QUESTIONS = 12;
/** Upper bound for the stored walkthrough and transcript schemas; far beyond a real challenge. */
export const MAX_QUESTIONS = 20;
/** whisper-1 reads only the last 224 tokens of its prompt: about 900 characters. */
const MAX_HINT_LENGTH = 900;
const MAX_QUESTION_LENGTH = 2_000;

export const CHALLENGE_FORM_MESSAGES = {
  timeLimit: `Time limit is ${MIN_TIME_LIMIT_MINUTES} to ${MAX_TIME_LIMIT_MINUTES} minutes.`,
  deadline: `Submission deadline is ${MIN_DEADLINE_DAYS} to ${MAX_DEADLINE_DAYS} days after the invite.`,
  readSeconds: `Reading time is ${MIN_READ_SECONDS} to ${MAX_READ_SECONDS} seconds.`,
  answerSeconds: `Answer time is ${MIN_ANSWER_SECONDS} to ${MAX_ANSWER_SECONDS} seconds.`,
  questionText: "Every question needs its text.",
  questionCount: `A challenge has 1 to ${MAX_CONFIGURED_QUESTIONS} questions.`,
} as const;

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

const timeLimitSchema = z.coerce.number(CHALLENGE_FORM_MESSAGES.timeLimit).int(CHALLENGE_FORM_MESSAGES.timeLimit).min(MIN_TIME_LIMIT_MINUTES, CHALLENGE_FORM_MESSAGES.timeLimit).max(MAX_TIME_LIMIT_MINUTES, CHALLENGE_FORM_MESSAGES.timeLimit);
const deadlineDaysSchema = z.coerce.number(CHALLENGE_FORM_MESSAGES.deadline).int(CHALLENGE_FORM_MESSAGES.deadline).min(MIN_DEADLINE_DAYS, CHALLENGE_FORM_MESSAGES.deadline).max(MAX_DEADLINE_DAYS, CHALLENGE_FORM_MESSAGES.deadline);
const readSecondsSchema = z.coerce.number(CHALLENGE_FORM_MESSAGES.readSeconds).int(CHALLENGE_FORM_MESSAGES.readSeconds).min(MIN_READ_SECONDS, CHALLENGE_FORM_MESSAGES.readSeconds).max(MAX_READ_SECONDS, CHALLENGE_FORM_MESSAGES.readSeconds);
const answerSecondsSchema = z.coerce.number(CHALLENGE_FORM_MESSAGES.answerSeconds).int(CHALLENGE_FORM_MESSAGES.answerSeconds).min(MIN_ANSWER_SECONDS, CHALLENGE_FORM_MESSAGES.answerSeconds).max(MAX_ANSWER_SECONDS, CHALLENGE_FORM_MESSAGES.answerSeconds);

const questionSchema = z
  .object({
    text: z.string(CHALLENGE_FORM_MESSAGES.questionText).trim().min(1, CHALLENGE_FORM_MESSAGES.questionText).max(MAX_QUESTION_LENGTH, `Keep a question under ${MAX_QUESTION_LENGTH} characters.`),
    answerSeconds: answerSecondsSchema,
  })
  .strict();

const questionsSchema = z.array(questionSchema, CHALLENGE_FORM_MESSAGES.questionCount).min(1, CHALLENGE_FORM_MESSAGES.questionCount).max(MAX_CONFIGURED_QUESTIONS, CHALLENGE_FORM_MESSAGES.questionCount);

/** The seed: challenges/<id>/challenge.json, read once per id when the database has no row yet. */
export const challengeSettingsSchema = z
  .object({
    id: challengeIdSchema,
    /** "Library Loans": the candidate pages, dashboard card, board chip and feedback subject. */
    title: z.string().trim().min(1).max(MAX_LABEL_LENGTH),
    /** The role the challenge hires for, on the company invite page. */
    role: z.string().trim().min(1).max(MAX_LABEL_LENGTH),
    /** When the challenge was written ("2026-10-01"): the Challenges page's date. */
    createdOn: z.iso.date(),
    timeLimitMinutes: timeLimitSchema,
    /** The invite deadline: 11:59 PM PT this many days after the invite. */
    deadlineDays: deadlineDaysSchema,
    /** Time to read each question before its answer time starts. */
    readSeconds: readSecondsSchema,
    /** The file the walkthrough IDE opens first, relative to starter/. */
    readme: repoPathSchema,
    /** Context and terms for the transcriber, so it does not mishear them. */
    transcriptionHint: z.string().trim().min(1).max(MAX_HINT_LENGTH),
    questions: questionsSchema,
  })
  .strict();
export type ChallengeSettings = Readonly<z.infer<typeof challengeSettingsSchema>>;

/** The stored record: the seed plus a version (raised by one per save, compared on save) and when it was saved. */
export const challengeSchema = challengeSettingsSchema.extend({
  version: z.number().int().positive(),
  updatedAt: z.iso.datetime(),
});
export type Challenge = Readonly<z.infer<typeof challengeSchema>>;
export type ChallengeQuestion = Challenge["questions"][number];

/** What the Configuration form saves, checked at the boundary with the messages it shows. */
export const challengeFormSchema = z
  .object({
    timeLimitMinutes: timeLimitSchema,
    deadlineDays: deadlineDaysSchema,
    readSeconds: readSecondsSchema,
    questions: questionsSchema,
  })
  .strict();
export type ChallengeForm = z.infer<typeof challengeFormSchema>;

/** What the invite dialog offers. */
export interface ChallengeChoice {
  readonly id: string;
  readonly title: string;
}
