/** The Configuration form's draft and its rules, apart from React: the limits, the hour split and the per-field errors. Pure. */
import {
  type Challenge,
  type ChallengeForm,
  challengeFormSchema,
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

/** Every rule the draft breaks, by row: the schema's own messages, the first one per row. */
export function fieldErrorsOf(draft: Draft): FieldErrors {
  const parsed = challengeFormSchema.safeParse(draft);
  if (parsed.success) return {};
  return parsed.error.issues.reduce<FieldErrors>((found, issue) => {
    const [field, index] = issue.path;
    const key = field === "questions" && typeof index === "number" ? QUESTION_KEY(index) : String(field);
    return key in found ? found : { ...found, [key]: issue.message };
  }, {});
}
