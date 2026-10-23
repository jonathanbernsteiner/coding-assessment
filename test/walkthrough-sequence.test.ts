import { describe, expect, it } from "vitest";
import { progressOf } from "../lib/walkthrough/progress.ts";
import { QUESTION_COUNT } from "../lib/walkthrough/questions.ts";
import { advance, moveOn, phaseRemainingMs, type Run, type RunEvent, startRun } from "../lib/walkthrough/sequence.ts";
import { formatClock, formatDuration } from "../lib/walkthrough/timing.ts";
import { applyAll, inTake, startTakeEvent, TIMING } from "./walkthrough-helpers.ts";

describe("question sequence", () => {
  it("shows the first question to read, then starts the answer exactly when the read time is up", () => {
    const start = startRun(0, 0, TIMING);
    expect(start.run).toMatchObject({ stage: "reading", index: 0, shownAtMs: 0, firstIndex: 0 });
    expect(start.events).toEqual([{ type: "question_shown", index: 0, atMs: 0 }]);
    expect(advance(start.run, TIMING.readMs - 1, TIMING).events).toEqual([]);

    // The tick comes late; the offset is still the moment the read time ended.
    const answering = advance(start.run, TIMING.readMs + 50, TIMING);
    expect(answering.run).toMatchObject({ stage: "answering", answerStartedAtMs: TIMING.readMs });
    expect(answering.events).toEqual([{ type: "answer_started", index: 0, atMs: TIMING.readMs }]);
    expect(phaseRemainingMs(answering.run, TIMING.readMs + 20, TIMING)).toBe(100);
  });

  it("moves on to the next question when the answer time runs out", () => {
    const answering = advance(startRun(1, 0, TIMING).run, TIMING.readMs, TIMING).run;
    const end = TIMING.readMs + 60;
    const next = advance(answering, end, TIMING);
    expect(next.events).toEqual([
      { type: "question_ended", index: 1, atMs: end, reason: "time_up" },
      { type: "question_shown", index: 2, atMs: end },
    ]);
  });

  it("moves on early with Next, only while answering", () => {
    const reading = startRun(0, 0, TIMING).run;
    expect(moveOn(reading, 5, TIMING)).toEqual({ run: reading, events: [] });

    const answering = advance(reading, TIMING.readMs, TIMING).run;
    const early = moveOn(answering, 50, TIMING);
    expect(early.run).toMatchObject({ stage: "reading", index: 1, shownAtMs: 50 });
    expect(early.events).toEqual([
      { type: "question_ended", index: 0, atMs: 50, reason: "next" },
      { type: "question_shown", index: 1, atMs: 50 },
    ]);
  });

  it("does not let a late click skip a question that just appeared", () => {
    const answering = advance(startRun(0, 0, TIMING).run, TIMING.readMs, TIMING).run;
    const late = moveOn(answering, TIMING.readMs + 125, TIMING);
    expect(late.run).toMatchObject({ stage: "reading", index: 1, shownAtMs: TIMING.readMs + 120 });
  });

  it("catches up on several transitions after a long stall, in order", () => {
    const stalled = advance(startRun(0, 0, TIMING).run, 10_000, TIMING);
    expect(stalled.events.slice(0, 4).map((event) => event.type)).toEqual([
      "answer_started",
      "question_ended",
      "question_shown",
      "answer_started",
    ]);
    expect(stalled.run).toEqual({ stage: "finished" });
  });

  it("finishes by itself after question 7 and the server then accepts the submit", () => {
    const run = (from: Run, nowMs: number, collected: readonly RunEvent[]): readonly RunEvent[] => {
      const step = advance(from, nowMs, TIMING);
      const events = [...collected, ...step.events];
      return step.run.stage === "finished" ? events : run(step.run, nowMs + 10, events);
    };
    const start = startRun(0, 0, TIMING);
    const events = run(start.run, 0, start.events);
    expect(events).toHaveLength(QUESTION_COUNT * 3);
    expect(events.at(-1)).toMatchObject({ type: "question_ended", index: QUESTION_COUNT - 1, reason: "time_up" });

    const recorded = applyAll(null, [startTakeEvent(0), ...inTake(1, events), { type: "complete" }]);
    expect(recorded.status).toBe("submitted");
    expect(recorded.questions.map((q) => q.endReason)).toEqual(Array(QUESTION_COUNT).fill("time_up"));
  });

  it("has nothing to ask when every question is answered", () => {
    expect(startRun(QUESTION_COUNT, 0, TIMING)).toEqual({ run: { stage: "finished" }, events: [] });
  });
});

describe("resume after a reload", () => {
  const answerFirstTwo = (): RunEvent[] => {
    const q1 = moveOn(advance(startRun(0, 0, TIMING).run, 20, TIMING).run, 40, TIMING);
    const q2 = moveOn(advance(q1.run, 60, TIMING).run, 80, TIMING);
    return [...startRun(0, 0, TIMING).events, { type: "answer_started", index: 0, atMs: 20 }, ...q1.events,
      { type: "answer_started", index: 1, atMs: 60 }, ...q2.events];
  };

  it("continues at the next question when the reload hit mid answer, and never restarts", () => {
    const before = applyAll(null, [
      startTakeEvent(0),
      ...inTake(1, answerFirstTwo()),
      { type: "answer_started", take: 1, index: 2, atMs: 100 },
    ]);
    const resumed = applyAll(before, [startTakeEvent(1)]);
    expect(progressOf(resumed)).toEqual({ status: "recording", take: 2, nextIndex: 3 });
    expect(resumed.questions[2]).toMatchObject({ index: 2, take: 1, endedAtMs: null, endReason: "interrupted" });

    const next = startRun(progressOf(resumed).nextIndex, 0, TIMING);
    expect(next.run).toMatchObject({ stage: "reading", index: 3 });
    expect(() => applyAll(resumed, inTake(2, startRun(0, 0, TIMING).events))).toThrow(/answered before take 2/);
  });

  it("asks a question again when the reload hit while it was only being read", () => {
    const before = applyAll(null, [startTakeEvent(0), ...inTake(1, answerFirstTwo())]);
    expect(before.questions).toHaveLength(3);
    const resumed = applyAll(before, [startTakeEvent(1)]);
    expect(progressOf(resumed).nextIndex).toBe(2);
    expect(resumed.questions).toHaveLength(2);
  });
});

describe("clock formats", () => {
  it("rounds countdowns up and writes durations in words", () => {
    expect(formatClock(240_000)).toBe("4:00");
    expect(formatClock(6_001)).toBe("0:07");
    expect(formatClock(-5)).toBe("0:00");
    expect(formatDuration(20_000)).toBe("20 seconds");
    expect(formatDuration(1_000)).toBe("1 second");
    expect(formatDuration(120_000)).toBe("2 minutes");
  });
});
