/** The Configuration form's draft and its rules, apart from React: the limits, the hour split, the per-field errors and the kept draft. Pure. */
import { z } from "zod";
import {
  type Challenge,
  type ChallengeForm,
  challengeFormSchemaFor,
  MAX_CONFIGURED_QUESTIONS,
  MAX_DEADLINE_DAYS,
  MAX_READ_SECONDS,
  MAX_TIME_LIMIT_MINUTES,
  MIN_DEADLINE_DAYS,
  MIN_READ_SECONDS,
  MINUTES_PER_HOUR,
} from "../../../lib/challenges/schema.ts";

export type Draft = ChallengeForm;
/** One message per wrong row: "timeLimitMinutes", "deadlineDays", "readSeconds", "questions", "questions.2" (that question's text or seconds). */
export type FieldErrors = Readonly<Record<string, string>>;

/** A new question's answer time. */
export const NEW_QUESTION_SECONDS = 120;
export const LIMITS = {
  maxHours: Math.floor(MAX_TIME_LIMIT_MINUTES / MINUTES_PER_HOUR),
  maxMinutesOfHour: MINUTES_PER_HOUR - 1,
  minDays: MIN_DEADLINE_DAYS,
  maxDays: MAX_DEADLINE_DAYS,
  minReadSeconds: MIN_READ_SECONDS,
  maxReadSeconds: MAX_READ_SECONDS,
} as const;

export const draftOf = (challenge: Challenge): Draft => ({
  timeLimitMinutes: challenge.timeLimitMinutes,
  deadlineDays: challenge.deadlineDays,
  readSeconds: challenge.readSeconds,
  desktopEditors: challenge.desktopEditors,
  questions: challenge.questions.map((question) => ({ text: question.text, answerSeconds: question.answerSeconds })),
});
export const isSameDraft = (a: Draft, b: Draft) => JSON.stringify(a) === JSON.stringify(b);
export const numberOf = (value: string) => (value === "" ? 0 : Number(value));

/** 125 minutes as 2 h 5 min. */
export const splitMinutes = (total: number) => ({ hours: Math.floor(total / MINUTES_PER_HOUR), minutes: total % MINUTES_PER_HOUR });
export const toMinutes = (hours: number, minutes: number) => hours * MINUTES_PER_HOUR + minutes;

export const QUESTION_KEY = (index: number) => `questions.${index}`;

/** Every rule the draft breaks, by row: the schema's own messages, the first one per row. With invites, no questions is one of them. */
export function fieldErrorsOf(draft: Draft, hasInvites: boolean): FieldErrors {
  const parsed = challengeFormSchemaFor(hasInvites).safeParse(draft);
  if (parsed.success) return {};
  return parsed.error.issues.reduce<FieldErrors>((found, issue) => {
    const [field, index] = issue.path;
    const key = field === "questions" && typeof index === "number" ? QUESTION_KEY(index) : String(field);
    return key in found ? found : { ...found, [key]: issue.message };
  }, {});
}

/** An unsaved draft kept in session storage for the version it was made on (use-kept-draft.ts). */
export interface KeptDraft {
  readonly version: number;
  readonly draft: Draft;
}

/**
 * The form's fields as a draft holds them: every one required and nothing filled in, since a draft
 * from before a field existed (desktopEditors) would otherwise come back with the form schema's
 * default and the next save would flip a switch nobody touched. Values stay as typed (a half-written
 * question is still a draft); the form's limits are checked on Save.
 */
const draftShapeSchema = z
  .object({
    timeLimitMinutes: z.number(),
    deadlineDays: z.number(),
    readSeconds: z.number(),
    desktopEditors: z.boolean(),
    questions: z.array(z.object({ text: z.string(), answerSeconds: z.number() }).strict()).max(MAX_CONFIGURED_QUESTIONS),
  })
  .strict() satisfies z.ZodType<Draft>;

const keptDraftSchema = z.object({ version: z.number().int().positive(), draft: draftShapeSchema }).strict();

/** The kept draft from its stored text; null for anything else (an older shape, a broken string): that draft is dropped. */
export function parseKeptDraft(raw: string): KeptDraft | null {
  try {
    return keptDraftSchema.safeParse(JSON.parse(raw)).data ?? null;
  } catch {
    return null;
  }
}
