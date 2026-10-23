import { QUESTION_COUNT } from "../walkthrough/questions.ts";
import type { EndReason, Walkthrough } from "../walkthrough/schema.ts";

/** Where one answer sits in the recording, from its stored offsets. */
export interface AnswerWindow {
  /** 1-based. */
  readonly question: number;
  readonly take: number;
  readonly startMs: number;
  /** Null when the answer ran until its take's video ended (reload or crash mid answer). */
  readonly endMs: number | null;
  readonly endReason: EndReason | null;
}

export type AnswerSlot =
  | { readonly kind: "answered"; readonly window: AnswerWindow }
  | { readonly kind: "not_answered"; readonly question: number };

/**
 * One slot per question, in order. An answer counts once its answer time started; a question
 * that was only read, or never shown, is not answered. No walkthrough means no slots at all.
 */
export function answerSlots(walkthrough: Walkthrough | null): readonly AnswerSlot[] {
  if (walkthrough === null) return [];
  return Array.from({ length: QUESTION_COUNT }, (_, index): AnswerSlot => {
    const asked = walkthrough.questions.find((question) => question.index === index);
    if (asked === undefined || asked.answerStartedAtMs === null) return { kind: "not_answered", question: index + 1 };
    return {
      kind: "answered",
      window: {
        question: index + 1,
        take: asked.take,
        startMs: asked.answerStartedAtMs,
        endMs: asked.endedAtMs,
        endReason: asked.endReason,
      },
    };
  });
}

/** The takes that hold at least one answer, ascending. */
export function takesWithAnswers(slots: readonly AnswerSlot[]): readonly number[] {
  const takes = slots.flatMap((slot) => (slot.kind === "answered" ? [slot.window.take] : []));
  return [...new Set(takes)].sort((a, b) => a - b);
}
