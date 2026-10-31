/**
 * What a challenge record holds: the seed shape of challenges/<id>/challenge.json, the stored record
 * (seed plus version and updatedAt) and the Configuration form. Pure, no Node imports.
 */
import { z } from "zod";

/** The id names the folder, the repo folder in the sandbox and the snapshot env variable. */
export const CHALLENGE_ID_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const MAX_ID_LENGTH = 40;
const MAX_LABEL_LENGTH = 80;
/** A workspace sandbox lives the time limit plus 5 minutes, and a Vercel Pro sandbox runs 5 hours at most: 4 h 55 min. */
const MIN_TIME_LIMIT_MINUTES = 1;
export const MAX_TIME_LIMIT_MINUTES = 295;
export const MINUTES_PER_HOUR = 60;
/** "4 h 55 min" */
export const MAX_TIME_LIMIT_LABEL = `${Math.floor(MAX_TIME_LIMIT_MINUTES / MINUTES_PER_HOUR)} h ${MAX_TIME_LIMIT_MINUTES % MINUTES_PER_HOUR} min`;
/** The most days after the invite; beyond two months an invite is stale anyway. */
export const MIN_DEADLINE_DAYS = 1;
export const MAX_DEADLINE_DAYS = 60;
export const MIN_READ_SECONDS = 5;
export const MAX_READ_SECONDS = 60;
/** Half a minute to ten minutes per answer; the upper bound matches the walkthrough env overrides. */
export const MIN_ANSWER_SECONDS = 30;
export const MAX_ANSWER_SECONDS = 600;
/** What an uploaded challenge starts with (Library Loans's values). */
export const DEFAULT_TIME_LIMIT_MINUTES = 30;
export const DEFAULT_DEADLINE_DAYS = 7;
export const DEFAULT_READ_SECONDS = 20;
/** How many questions a challenge may ask. */
export const MAX_CONFIGURED_QUESTIONS = 12;
/** Upper bound for the stored walkthrough and transcript schemas; far beyond a real challenge. */
export const MAX_QUESTIONS = 20;
/** whisper-1 reads only the last 224 tokens of its prompt: about 900 characters. */
const MAX_HINT_LENGTH = 900;
const MAX_QUESTION_LENGTH = 2_000;

export const CHALLENGE_FORM_MESSAGES = {
  timeLimit: `Time limit is ${MIN_TIME_LIMIT_MINUTES} minute to ${MAX_TIME_LIMIT_LABEL}.`,
  deadline: `Submission deadline is ${MIN_DEADLINE_DAYS} to ${MAX_DEADLINE_DAYS} days after the invite.`,
  readSeconds: `Reading time is ${MIN_READ_SECONDS} to ${MAX_READ_SECONDS} seconds.`,
  answerSeconds: `Answer time is ${MIN_ANSWER_SECONDS} to ${MAX_ANSWER_SECONDS} seconds.`,
  questionText: "Every question needs its text.",
  questionCount: `An assessment has 1 to ${MAX_CONFIGURED_QUESTIONS} questions.`,
  questionMax: `An assessment has ${MAX_CONFIGURED_QUESTIONS} questions at most.`,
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

/**
 * The questions as one invite's walkthrough asks them (lib/invite/schema.ts), copied from the challenge
 * when the record page first opens. Stored on invites, so it checks only the shape: a later change of
 * the form's limits must not make a stored invite unreadable.
 */
export const questionSnapshotSchema = z
  .array(z.object({ text: z.string().min(1), answerSeconds: z.number().int().positive() }).strict())
  .max(MAX_QUESTIONS);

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
    /** The stack and terms of the answers. Stored only: never sent to the transcriber, which wrote it into quiet answers. */
    transcriptionHint: z.string().trim().min(1).max(MAX_HINT_LENGTH),
    questions: questionsSchema,
  })
  .strict();

/** Where a challenge's workspace image stands: queued for the snapshot job, being built, built, or failed (Retry queues it again). */
const SNAPSHOT_STATES = ["pending", "building", "ready", "failed"] as const;
const MAX_SNAPSHOT_ERROR_LENGTH = 500;

/** The zip a challenge was uploaded with, in the artifact store; `root` is the folder prefix every path loses ("" or "my-challenge/"). */
export const starterArchiveSchema = z
  .object({
    key: z.string().min(1),
    bytes: z.number().int().nonnegative(),
    root: z.string().refine((root) => root === "" || root.endsWith("/"), "The root prefix ends with a slash"),
  })
  .strict();
export type StarterArchive = Readonly<z.infer<typeof starterArchiveSchema>>;

/**
 * The stored record: the seed plus a version (raised by one per save, compared on save) and when it
 * was saved; then the lifecycle fields (defaults for rows and files written before they existed):
 * the workspace image, the uploaded starter (null for a challenge whose starter is in the repo) and
 * the archive date. An uploaded challenge starts with no questions; the form asks for at least one.
 */
export const challengeSchema = challengeSettingsSchema.extend({
  version: z.number().int().positive(),
  updatedAt: z.iso.datetime(),
  questions: z.array(questionSchema).max(MAX_CONFIGURED_QUESTIONS, CHALLENGE_FORM_MESSAGES.questionCount),
  snapshotId: z.string().min(1).nullable().default(null),
  snapshotState: z.enum(SNAPSHOT_STATES).default("pending"),
  /** When the state last changed; null for a record from before the job existed. */
  snapshotAt: z.iso.datetime().nullable().default(null),
  /** Why the last build failed, for the status chip; null otherwise. */
  snapshotError: z.string().max(MAX_SNAPSHOT_ERROR_LENGTH).nullable().default(null),
  starterArchive: starterArchiveSchema.nullable().default(null),
  archivedAt: z.iso.datetime().nullable().default(null),
  /** Candidates may connect VS Code, Cursor or SSH to their workspace; false leaves the browser VS Code only. */
  desktopEditors: z.boolean().default(true),
});
export type Challenge = Readonly<z.infer<typeof challengeSchema>>;
export type ChallengeQuestion = Challenge["questions"][number];

export const isArchived = (challenge: Pick<Challenge, "archivedAt">): boolean => challenge.archivedAt !== null;
/** Invites and test runs need at least one walkthrough question. */
export const hasQuestions = (challenge: Pick<Challenge, "questions">): boolean => challenge.questions.length > 0;

/** Rename: the new title, trimmed, within the label length. */
const TITLE_LENGTH_MESSAGE = `Keep the title under ${MAX_LABEL_LENGTH} characters.`;
export const challengeTitleSchema = z.string("Enter a title.").trim().min(1, "Enter a title.").max(MAX_LABEL_LENGTH, TITLE_LENGTH_MESSAGE);

/** The length message for a challenge title as it is typed, or null while it fits. */
export function challengeTitleLengthIssue(title: string): string | null {
  return title.trim().length > MAX_LABEL_LENGTH ? TITLE_LENGTH_MESSAGE : null;
}

/**
 * What the Configuration form saves, checked at the boundary with the messages it shows. No questions
 * yet is allowed; the
 * assessment then stays a draft, which takes no invites or runs. Once a candidate is invited, use
 * challengeFormSchemaFor(true): their walkthrough needs its questions.
 */
export const challengeFormSchema = z
  .object({
    timeLimitMinutes: timeLimitSchema,
    deadlineDays: deadlineDaysSchema,
    readSeconds: readSecondsSchema,
    questions: z.array(questionSchema).max(MAX_CONFIGURED_QUESTIONS, CHALLENGE_FORM_MESSAGES.questionMax),
    desktopEditors: z.boolean().default(true),
  })
  .strict();
export type ChallengeForm = z.infer<typeof challengeFormSchema>;

/** The form of an assessment with invites: 1 to N questions again, so no invited candidate reaches a walkthrough without one. */
const invitedChallengeFormSchema = challengeFormSchema.extend({ questions: questionsSchema });

/** The form's rules for this assessment: zero questions only while it has no invite (test runs do not count). */
export const challengeFormSchemaFor = (hasInvites: boolean) => (hasInvites ? invitedChallengeFormSchema : challengeFormSchema);

/** What the invite dialog offers; the role, when given, shows under the field ("For Software Engineer."). */
export interface ChallengeChoice {
  readonly id: string;
  readonly title: string;
  readonly role?: string;
}
