/**
 * The question sequence as the record page runs it: read, answer, Next or Previous. Pure and
 * clock free: every function takes the current offset into the take (ms since recording started)
 * and returns the new run plus the events to report, so a late timer tick still yields exact offsets.
 *
 * Going back: Previous shows the question before, straight in its answer phase with the answer
 * time it has left (its clock pauses while it is off screen, so going back never adds time), and
 * only while it has time left. A question not answered yet is read again in full. Previous stops
 * at the first question of the take: after a reload, earlier answers are final, so every answer
 * stays inside one take's video.
 */
import type { QuestionEvent } from "./schema.ts";
import { questionCountOf, type WalkthroughTiming } from "./timing.ts";

/** One question's answer clock within a take. */
export interface QuestionClock {
  readonly isAnswerStarted: boolean;
  /** Answer time left, not counting the visit on screen now. */
  readonly answerLeftMs: number;
}

interface Visit {
  readonly index: number;
  readonly shownAtMs: number;
  readonly clocks: readonly QuestionClock[];
  /** The first question of this take: Previous stops here. */
  readonly firstIndex: number;
}

export type Run =
  | ({ readonly stage: "reading" } & Visit)
  | ({ readonly stage: "answering"; readonly answerStartedAtMs: number } & Visit)
  | { readonly stage: "finished" };

type Active = Exclude<Run, { stage: "finished" }>;
type Reading = Extract<Run, { stage: "reading" }>;
type Answering = Extract<Run, { stage: "answering" }>;
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type LeaveReason = Extract<QuestionEvent, { type: "question_ended" }>["reason"];

/** A question event without its take number: the record page adds that before sending. */
export type RunEvent = DistributiveOmit<QuestionEvent, "take">;

export interface Step {
  readonly run: Run;
  readonly events: readonly RunEvent[];
}

const FINISHED: Run = { stage: "finished" };
type SequenceTiming = Pick<WalkthroughTiming, "readMs" | "answerMs">;

export function answerMsOf(timing: SequenceTiming, index: number): number {
  const ms = timing.answerMs[index];
  if (ms === undefined) throw new Error(`No answer time for question ${index + 1}`);
  return ms;
}

function clockOf(clocks: readonly QuestionClock[], index: number): QuestionClock {
  const clock = clocks[index];
  if (clock === undefined) throw new Error(`No clock for question ${index + 1}`);
  return clock;
}

const withClock = (clocks: readonly QuestionClock[], index: number, clock: QuestionClock) =>
  clocks.map((existing, at) => (at === index ? clock : existing));

/** Questions before `nextIndex` were answered in an earlier take: final, no time left. */
function initialClocks(nextIndex: number, timing: SequenceTiming): readonly QuestionClock[] {
  return Array.from({ length: questionCountOf(timing) }, (_, index) =>
    index < nextIndex ? { isAnswerStarted: true, answerLeftMs: 0 } : { isAnswerStarted: false, answerLeftMs: answerMsOf(timing, index) },
  );
}

/**
 * Shows a question: read first if its answer never started, else straight back to answering.
 * `readUsedMs` is read time already spent before it showed (the first question's reading ran while
 * the share modal waited): the reading ends that much sooner.
 */
function enter(index: number, atMs: number, base: Pick<Visit, "clocks" | "firstIndex">, readUsedMs: number = 0): Step {
  const visit: Visit = { index, shownAtMs: atMs - readUsedMs, clocks: base.clocks, firstIndex: base.firstIndex };
  const shown: RunEvent = { type: "question_shown", index, atMs };
  if (!clockOf(base.clocks, index).isAnswerStarted) return { run: { stage: "reading", ...visit }, events: [shown] };
  return { run: { stage: "answering", ...visit, answerStartedAtMs: atMs }, events: [shown, { type: "answer_started", index, atMs }] };
}

/**
 * Starts (or resumes) at the first unanswered question. Past the last one there is nothing to ask.
 * `readUsedMs`: the first question's reading that already ran while the screen was not shared yet; used up, it starts answering.
 */
export function startRun(nextIndex: number, nowMs: number, timing: SequenceTiming, readUsedMs: number = 0): Step {
  if (nextIndex >= questionCountOf(timing)) return { run: FINISHED, events: [] };
  const base = { clocks: initialClocks(nextIndex, timing), firstIndex: nextIndex };
  const usedMs = Math.min(Math.max(0, readUsedMs), timing.readMs);
  const shown = enter(nextIndex, nowMs, base, usedMs);
  if (usedMs < timing.readMs || shown.run.stage !== "reading") return shown;
  const answering = startAnswer(shown.run, nowMs);
  return { run: answering.run, events: [...shown.events, ...answering.events] };
}

function startAnswer(run: Reading, atMs: number): Step {
  const clocks = withClock(run.clocks, run.index, { ...clockOf(run.clocks, run.index), isAnswerStarted: true });
  return { run: { ...run, stage: "answering", clocks, answerStartedAtMs: atMs }, events: [{ type: "answer_started", index: run.index, atMs }] };
}

/** Takes the question off screen, its clock down by the answer time this visit used, and shows `index`. */
function goTo(run: Active, atMs: number, reason: LeaveReason, index: number): Step {
  // One clock per question: past the last clock there is nothing left to ask.
  const clock = clockOf(run.clocks, run.index);
  const usedMs = run.stage === "answering" ? atMs - run.answerStartedAtMs : 0;
  const clocks = withClock(run.clocks, run.index, { ...clock, answerLeftMs: Math.max(0, clock.answerLeftMs - usedMs) });
  const ended: RunEvent = { type: "question_ended", index: run.index, atMs, reason };
  if (index >= run.clocks.length) return { run: FINISHED, events: [ended] };
  const shown = enter(index, atMs, { clocks, firstIndex: run.firstIndex });
  return { run: shown.run, events: [ended, ...shown.events] };
}

/** When the answer on screen runs out; null only for a question without any answer time. */
function answerEndsAtMs(run: Answering): number | null {
  const leftMs = clockOf(run.clocks, run.index).answerLeftMs;
  return leftMs === 0 ? null : run.answerStartedAtMs + leftMs;
}

/** The one transition due at `nowMs`, timed at the moment it was due rather than when we noticed. */
function dueTransition(run: Run, nowMs: number, timing: SequenceTiming): Step | null {
  if (run.stage === "reading") {
    const atMs = run.shownAtMs + timing.readMs;
    return nowMs < atMs ? null : startAnswer(run, atMs);
  }
  if (run.stage === "answering") {
    const atMs = answerEndsAtMs(run);
    return atMs === null || nowMs < atMs ? null : goTo(run, atMs, "time_up", run.index + 1);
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
 * Catches up on due timers first, then acts only if the same question is still on screen: a late
 * click never lands on a question that just appeared.
 */
function actOnScreen(run: Run, nowMs: number, timing: SequenceTiming, act: (current: Active) => Step | null): Step {
  const caughtUp = advance(run, nowMs, timing);
  const current = caughtUp.run;
  if (run.stage === "finished" || current.stage === "finished" || current.index !== run.index) return caughtUp;
  const acted = act(current);
  return acted === null ? caughtUp : { run: acted.run, events: [...caughtUp.events, ...acted.events] };
}

/** "Next ›" (or "Finish recording" on the last question): ends the answer now. Does nothing while reading. */
export function moveOn(run: Run, nowMs: number, timing: SequenceTiming): Step {
  return actOnScreen(run, nowMs, timing, (current) => (current.stage === "answering" ? goTo(current, nowMs, "next", current.index + 1) : null));
}

/** "Start answering": skips the rest of the read time. */
export function startAnswering(run: Run, nowMs: number, timing: SequenceTiming): Step {
  return actOnScreen(run, nowMs, timing, (current) => (current.stage === "reading" ? startAnswer(current, nowMs) : null));
}

/** The question before is in this take and still has answer time. */
export function canGoBack(run: Run): boolean {
  if (run.stage === "finished" || run.index <= run.firstIndex) return false;
  return clockOf(run.clocks, run.index - 1).answerLeftMs > 0;
}

/** "Previous": back to the question before, in reading or answering. */
export function goBack(run: Run, nowMs: number, timing: SequenceTiming): Step {
  return actOnScreen(run, nowMs, timing, (current) => (canGoBack(current) ? goTo(current, nowMs, "previous", current.index - 1) : null));
}

/** Time left in the current phase: reading, or the answer time this question has left. */
export function phaseRemainingMs(run: Run, nowMs: number, timing: SequenceTiming): number {
  switch (run.stage) {
    case "reading":
      return Math.max(0, run.shownAtMs + timing.readMs - nowMs);
    case "answering":
      return Math.max(0, clockOf(run.clocks, run.index).answerLeftMs - (nowMs - run.answerStartedAtMs));
    case "finished":
      return 0;
  }
}
