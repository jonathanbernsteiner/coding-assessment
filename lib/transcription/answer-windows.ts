import { QUESTION_COUNT } from "../walkthrough/questions.ts";
import type { AskedQuestion, EndReason, Walkthrough } from "../walkthrough/schema.ts";

/** One stretch of an answer in the recording, from its stored offsets. */
export interface AnswerPart {
  readonly take: number;
  readonly startMs: number;
  /** Null when the answer ran until its take's video ended (reload or crash mid answer). */
  readonly endMs: number | null;
}

/** Where one answer sits in the recording. More than one part when the candidate came back with Previous. */
export interface AnswerWindow {
  /** 1-based. */
  readonly question: number;
  /** In recording order; never empty. */
  readonly parts: readonly [AnswerPart, ...AnswerPart[]];
  /** How the last part ended. */
  readonly endReason: EndReason | null;
}

export type AnswerSlot =
  | { readonly kind: "answered"; readonly window: AnswerWindow }
  | { readonly kind: "not_answered"; readonly question: number };

function partOf(visit: AskedQuestion & { readonly answerStartedAtMs: number }): AnswerPart {
  return { take: visit.take, startMs: visit.answerStartedAtMs, endMs: visit.endedAtMs };
}

const isAnswerVisit = (visit: AskedQuestion): visit is AskedQuestion & { readonly answerStartedAtMs: number } =>
  visit.answerStartedAtMs !== null;

/**
 * One slot per question, in order. An answer is every time the question was on screen with its
 * answer time running; a question that was only read, or never shown, is not answered.
 * No walkthrough means no slots at all.
 */
export function answerSlots(walkthrough: Walkthrough | null): readonly AnswerSlot[] {
  if (walkthrough === null) return [];
  return Array.from({ length: QUESTION_COUNT }, (_, index): AnswerSlot => {
    const visits = walkthrough.questions.filter((visit) => visit.index === index).filter(isAnswerVisit);
    const [first, ...rest] = visits;
    if (first === undefined) return { kind: "not_answered", question: index + 1 };
    const endReason = (visits.at(-1) ?? first).endReason;
    return { kind: "answered", window: { question: index + 1, parts: [partOf(first), ...rest.map(partOf)], endReason } };
  });
}

/** The take, start and end the transcript record keeps: from the first part's start to the last part's end. */
export function windowSpan(window: AnswerWindow): { readonly take: number; readonly startMs: number; readonly endMs: number | null } {
  const first = window.parts[0];
  return { take: first.take, startMs: first.startMs, endMs: (window.parts.at(-1) ?? first).endMs };
}

/** The takes that hold at least one answer, ascending. */
export function takesWithAnswers(slots: readonly AnswerSlot[]): readonly number[] {
  const takes = slots.flatMap((slot) => (slot.kind === "answered" ? slot.window.parts.map((part) => part.take) : []));
  return [...new Set(takes)].sort((a, b) => a - b);
}
