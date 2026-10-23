/**
 * The question sequence as the record page runs it: read, answer, next. Pure and clock free:
 * every function takes the current offset into the take (ms since recording started) and
 * returns the new run plus the events to report, so a late timer tick still yields exact offsets.
 */
import { QUESTION_COUNT } from "./questions.ts";
import type { QuestionEvent } from "./schema.ts";
import type { WalkthroughTiming } from "./timing.ts";

export type Run =
  | { readonly stage: "reading"; readonly index: number; readonly shownAtMs: number }
  | { readonly stage: "answering"; readonly index: number; readonly shownAtMs: number; readonly answerStartedAtMs: number }
  | { readonly stage: "finished" };

type Answering = Extract<Run, { stage: "answering" }>;
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/** A question event without its take number: the record page adds that before sending. */
export type RunEvent = DistributiveOmit<QuestionEvent, "take">;

export interface Step {
  readonly run: Run;
  readonly events: readonly RunEvent[];
}

const FINISHED: Run = { stage: "finished" };
type SequenceTiming = Pick<WalkthroughTiming, "readMs" | "answerMs">;

function show(index: number, atMs: number): Step {
  return { run: { stage: "reading", index, shownAtMs: atMs }, events: [{ type: "question_shown", index, atMs }] };
}

/** Starts (or resumes) at the first unanswered question. Past the last one there is nothing to ask. */
export function startRun(nextIndex: number, nowMs: number): Step {
  return nextIndex >= QUESTION_COUNT ? { run: FINISHED, events: [] } : show(nextIndex, nowMs);
}

function endAndMoveOn(run: Answering, atMs: number, reason: "next" | "time_up"): Step {
  const ended: RunEvent = { type: "question_ended", index: run.index, atMs, reason };
  const nextIndex = run.index + 1;
  if (nextIndex >= QUESTION_COUNT) return { run: FINISHED, events: [ended] };
  const shown = show(nextIndex, atMs);
  return { run: shown.run, events: [ended, ...shown.events] };
}

export function answerMsOf(timing: SequenceTiming, index: number): number {
  const ms = timing.answerMs[index];
  if (ms === undefined) throw new Error(`No answer time for question ${index + 1}`);
  return ms;
}

/** The one transition due at `nowMs`, timed at the moment it was due rather than when we noticed. */
function dueTransition(run: Run, nowMs: number, timing: SequenceTiming): Step | null {
  if (run.stage === "reading") {
    const atMs = run.shownAtMs + timing.readMs;
    if (nowMs < atMs) return null;
    return {
      run: { stage: "answering", index: run.index, shownAtMs: run.shownAtMs, answerStartedAtMs: atMs },
      events: [{ type: "answer_started", index: run.index, atMs }],
    };
  }
  if (run.stage === "answering") {
    const atMs = run.answerStartedAtMs + answerMsOf(timing, run.index);
    return nowMs < atMs ? null : endAndMoveOn(run, atMs, "time_up");
  }
  return null;
}

/** Applies every transition that is due, also several at once after a long stall. */
export function advance(run: Run, nowMs: number, timing: SequenceTiming): Step {
  const due = dueTransition(run, nowMs, timing);
  if (due === null) return { run, events: [] };
  const rest = advance(due.run, nowMs, timing);
  return { run: rest.run, events: [...due.events, ...rest.events] };
}

/**
 * "Next question": ends the answer now and shows the next question (or finishes after the last).
 * Only acts on the answer the candidate is looking at; while reading it does nothing.
 */
export function moveOn(run: Run, nowMs: number, timing: SequenceTiming): Step {
  const caughtUp = advance(run, nowMs, timing);
  if (caughtUp.events.length > 0 || caughtUp.run.stage !== "answering") return caughtUp;
  return endAndMoveOn(caughtUp.run, nowMs, "next");
}

/** Time left in the current phase: reading or answering. */
export function phaseRemainingMs(run: Run, nowMs: number, timing: SequenceTiming): number {
  switch (run.stage) {
    case "reading":
      return Math.max(0, run.shownAtMs + timing.readMs - nowMs);
    case "answering":
      return Math.max(0, run.answerStartedAtMs + answerMsOf(timing, run.index) - nowMs);
    case "finished":
      return 0;
  }
}
