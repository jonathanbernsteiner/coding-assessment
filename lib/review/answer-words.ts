/**
 * The "A:" line of an answer: the candidate's own words, as transcribed, never a rewrite. A long
 * answer shows its start, cut at a word; the page offers the rest. Pure, no server imports.
 */
import type { QuestionTranscript } from "../transcription/types.ts";

/** About three lines of the question card; the rest is one click away. */
export const ANSWER_PREVIEW_CHARS = 280;

export interface AnswerWords {
  /** The transcript as stored, trimmed; "" when the answer holds no transcribed speech. */
  readonly full: string;
  /** The start of `full`, cut at the last space before the limit; `full` itself when it fits. */
  readonly preview: string;
  readonly isShortened: boolean;
}

/** The transcript of a transcribed answer; "" for every other status, whatever text a record holds. */
export function spokenText(answer: Pick<QuestionTranscript, "status" | "text">): string {
  return answer.status === "transcribed" ? answer.text.trim() : "";
}

/** `text` and the start of it that fits `limit` characters, cut where a word ends. */
export function answerWords(text: string, limit: number = ANSWER_PREVIEW_CHARS): AnswerWords {
  const full = text.trim();
  if (full.length <= limit) return { full, preview: full, isShortened: false };
  const cut = full.slice(0, limit);
  const lastSpace = cut.lastIndexOf(" ");
  const preview = (lastSpace > 0 ? cut.slice(0, lastSpace) : cut).trimEnd();
  return { full, preview, isShortened: true };
}
