/** Previous, Start answering and the per-question answer clocks, and what the server stores for them. */
import { describe, expect, it } from "vitest";
import { answerSlots, windowSpan } from "../lib/transcription/answer-windows.ts";
import { progressOf } from "../lib/walkthrough/progress.ts";
import { QUESTION_COUNT } from "./challenge.ts";
import type { Walkthrough } from "../lib/walkthrough/schema.ts";
import { advance, canGoBack, goBack, moveOn, phaseRemainingMs, type Run, type RunEvent, startAnswering, startRun, type Step } from "../lib/walkthrough/sequence.ts";
import { applyAll, inTake, startTakeEvent, TIMING } from "./walkthrough-helpers.ts";

type Action = (run: Run, nowMs: number, timing: typeof TIMING) => Step;

/** Plays actions at the given offsets, collecting every event like the record page sends them. */
function play(start: Step, actions: readonly (readonly [Action, number])[]): { readonly run: Run; readonly events: readonly RunEvent[] } {
  return actions.reduce(
    (state, [action, atMs]) => {
      const step = action(state.run, atMs, TIMING);
      return { run: step.run, events: [...state.events, ...step.events] };
    },
    { run: start.run, events: start.events },
  );
}

const tick: Action = advance;
const store = (events: readonly RunEvent[]): Walkthrough => applyAll(null, [startTakeEvent(0), ...inTake(1, events)]);

describe("Start answering", () => {
  it("skips the rest of the read time and starts the answer at the click", () => {
    const step = startAnswering(startRun(0, 0, TIMING).run, 7, TIMING);
    expect(step.events).toEqual([{ type: "answer_started", index: 0, atMs: 7 }]);
    expect(phaseRemainingMs(step.run, 7, TIMING)).toBe(TIMING.answerMs[0]);
    expect(startAnswering(step.run, 9, TIMING).events).toEqual([]);
  });
});

describe("Previous", () => {
  it("is not there on the first question of a take, also after a reload", () => {
    expect(canGoBack(startRun(0, 0, TIMING).run)).toBe(false);
    const resumed = startRun(3, 0, TIMING).run;
    expect(canGoBack(resumed)).toBe(false);
    expect(goBack(resumed, 5, TIMING)).toEqual({ run: resumed, events: [] });
  });

  it("goes back from an answer to the question before, which resumes with the answer time it had left", () => {
    // Q1: read 20, answer 20..50 (30 of 120 used), Q2 read 50..70, answer 70..90, Previous at 90.
    const { run, events } = play(startRun(0, 0, TIMING), [[tick, 20], [moveOn, 50], [tick, 70], [goBack, 90]]);
    expect(run).toMatchObject({ stage: "answering", index: 0, shownAtMs: 90, answerStartedAtMs: 90 });
    expect(phaseRemainingMs(run, 90, TIMING)).toBe(90);
    expect(events.slice(-3)).toEqual([
      { type: "question_ended", index: 1, atMs: 90, reason: "previous" },
      { type: "question_shown", index: 0, atMs: 90 },
      { type: "answer_started", index: 0, atMs: 90 },
    ]);

    // Next back to Q2: no second read, its clock went on from the 20 of 60 it had used.
    const back = moveOn(run, 100, TIMING);
    expect(back.run).toMatchObject({ stage: "answering", index: 1, answerStartedAtMs: 100 });
    expect(phaseRemainingMs(back.run, 100, TIMING)).toBe(40);
  });

  it("goes back while reading, and the question not answered yet is read again in full", () => {
    const { run } = play(startRun(0, 0, TIMING), [[tick, 20], [moveOn, 30], [goBack, 35]]);
    expect(run).toMatchObject({ stage: "answering", index: 0 });
    expect(phaseRemainingMs(run, 35, TIMING)).toBe(110);
    const again = moveOn(run, 40, TIMING).run;
    expect(again).toMatchObject({ stage: "reading", index: 1, shownAtMs: 40 });
    expect(phaseRemainingMs(again, 40, TIMING)).toBe(TIMING.readMs);
  });

  it("is greyed out once the question before has used all its answer time", () => {
    // Q1 runs out at 140 and Q2 is read: going back would add time, so Previous does nothing.
    const reading = advance(startRun(0, 0, TIMING).run, 140, TIMING).run;
    expect(reading).toMatchObject({ stage: "reading", index: 1 });
    expect(canGoBack(reading)).toBe(false);
    expect(goBack(reading, 150, TIMING)).toEqual({ run: reading, events: [] });
  });

  it("moves on by itself when a question it went back to runs out, to the next one where it left off", () => {
    // Q1 30 used, Q2 10 used, back to Q1 at 80 with 90 left: runs out at 170, Q2 resumes answering.
    const { run, events } = play(startRun(0, 0, TIMING), [[tick, 20], [moveOn, 50], [tick, 70], [goBack, 80], [tick, 170]]);
    expect(events.slice(-3)).toEqual([
      { type: "question_ended", index: 0, atMs: 170, reason: "time_up" },
      { type: "question_shown", index: 1, atMs: 170 },
      { type: "answer_started", index: 1, atMs: 170 },
    ]);
    expect(phaseRemainingMs(run, 170, TIMING)).toBe(50);
  });

  it("ignores a late click once the question it was meant for has left the screen", () => {
    const answering = advance(startRun(0, 0, TIMING).run, TIMING.readMs, TIMING).run;
    const next = advance(answering, 140, TIMING).run;
    const late = goBack(answering, 141, TIMING);
    expect(late.run).toEqual(next);
  });
});

describe("what the server stores after going back", () => {
  it("accepts every event and keeps each answer as the stretches it was really on screen", () => {
    const { events } = play(startRun(0, 0, TIMING), [[tick, 20], [moveOn, 50], [tick, 70], [goBack, 90], [moveOn, 100], [goBack, 105], [moveOn, 110]]);
    const walkthrough = store(events);
    expect(walkthrough.questions.map((visit) => [visit.index + 1, visit.answerStartedAtMs, visit.endedAtMs, visit.endReason])).toEqual([
      [1, 20, 50, "next"],
      [2, 70, 90, "previous"],
      [1, 90, 100, "next"],
      [2, 100, 105, "previous"],
      [1, 105, 110, "next"],
      [2, 110, null, null],
    ]);
    const parts = answerSlots(walkthrough, QUESTION_COUNT).flatMap((slot) => (slot.kind === "answered" ? [slot.window.parts.map((part) => [part.startMs, part.endMs])] : []));
    expect(parts).toEqual([[[20, 50], [90, 100], [105, 110]], [[70, 90], [100, 105], [110, null]]]);
    const first = answerSlots(walkthrough, QUESTION_COUNT)[0];
    expect(first?.kind === "answered" ? windowSpan(first.window) : null).toEqual({ take: 1, startMs: 20, endMs: 110 });
    expect(progressOf(walkthrough).nextIndex).toBe(2);
  });

  it("never gives a question more answer time than it has, however often the candidate goes back", () => {
    const pingPong = Array.from({ length: 130 }, (_, step) => 30 + step * 15).flatMap(
      (atMs, step): (readonly [Action, number])[] => [[step % 2 === 0 ? goBack : moveOn, atMs], [tick, atMs + 5]],
    );
    const finishOff = Array.from({ length: 40 }, (_, step) => 10_000 + step * 1_000).flatMap(
      (atMs): (readonly [Action, number])[] => [[tick, atMs], [moveOn, atMs + 1]],
    );
    const { run, events } = play(startRun(0, 0, TIMING), [[tick, 20], [moveOn, 25], ...pingPong, ...finishOff]);
    expect(run).toEqual({ stage: "finished" });
    const walkthrough = applyAll(store(events), [{ type: "complete" }]);
    expect(walkthrough.questions.filter((visit) => visit.endReason === "previous").length).toBeGreaterThan(QUESTION_COUNT * 2);
    for (const slot of answerSlots(walkthrough, QUESTION_COUNT)) {
      if (slot.kind !== "answered") throw new Error(`question ${slot.question} was not answered`);
      const usedMs = slot.window.parts.reduce((sum, part) => sum + ((part.endMs ?? 0) - part.startMs), 0);
      expect(usedMs).toBeLessThanOrEqual(TIMING.answerMs[slot.window.question - 1] ?? 0);
    }
  });
});
