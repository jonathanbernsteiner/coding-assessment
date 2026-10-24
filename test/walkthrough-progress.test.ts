import { describe, expect, it } from "vitest";
import { applyEvent, progressOf } from "../lib/walkthrough/progress.ts";
import { MAX_VISITS, type Walkthrough, type WalkthroughEvent } from "../lib/walkthrough/schema.ts";
import { QUESTION_COUNT } from "./challenge.ts";
import { START } from "./helpers.ts";
import { applyAll, startTakeEvent } from "./walkthrough-helpers.ts";

const shown = (index: number, atMs: number, take = 1): WalkthroughEvent => ({ type: "question_shown", take, index, atMs });
const answered = (index: number, atMs: number, take = 1): WalkthroughEvent => ({ type: "answer_started", take, index, atMs });
const ended = (index: number, atMs: number, take = 1): WalkthroughEvent => ({
  type: "question_ended",
  take,
  index,
  atMs,
  reason: "next",
});

function askAll(): WalkthroughEvent[] {
  return Array.from({ length: QUESTION_COUNT }, (_, index) => {
    const at = index * 100;
    return [shown(index, at), answered(index, at + 20), ended(index, at + 90)];
  }).flat();
}

function rejection(walkthrough: Walkthrough | null, event: WalkthroughEvent): string {
  const result = applyEvent(walkthrough, event, START, QUESTION_COUNT);
  if (result.ok) throw new Error(`Expected ${event.type} to be rejected`);
  return result.reason;
}

/** Applies events for a challenge with `count` questions; throws on the first refusal. */
function applyFor(count: number, events: readonly WalkthroughEvent[]): Walkthrough {
  return events.reduce<Walkthrough | null>((current, event) => {
    const result = applyEvent(current, event, START, count);
    if (!result.ok) throw new Error(result.reason);
    return result.walkthrough;
  }, null) as Walkthrough;
}

describe("a walkthrough of another length", () => {
  it("completes after the challenge's own number of questions, and has no question past it", () => {
    const two = [startTakeEvent(0), shown(0, 0), answered(0, 20), ended(0, 90), shown(1, 100), answered(1, 120), ended(1, 190)];
    const done = applyFor(2, [...two, { type: "complete" }]);
    expect(done.status).toBe("submitted");
    expect(() => applyFor(2, [...two, shown(2, 200)])).toThrow(/Question 3 does not exist/);
    expect(() => applyFor(3, [...two, { type: "complete" }])).toThrow(/Only 2 of 3 questions are answered/);
  });
});

describe("walkthrough events on the server", () => {
  it("opens the walkthrough with the first take and stamps recordedAt", () => {
    const walkthrough = applyAll(null, [startTakeEvent(0)]);
    expect(walkthrough).toMatchObject({ status: "recording", recordedAt: START.toISOString(), questions: [] });
    expect(walkthrough.takes).toEqual([expect.objectContaining({ number: 1, startedAt: START.toISOString() })]);
    expect(progressOf(null)).toEqual({ status: "not_started", take: null, nextIndex: 0 });
  });

  it("stores start and end offsets per question", () => {
    const walkthrough = applyAll(null, [startTakeEvent(0), shown(0, 500), answered(0, 20_500), ended(0, 80_000)]);
    expect(walkthrough.questions).toEqual([
      { index: 0, take: 1, shownAtMs: 500, answerStartedAtMs: 20_500, endedAtMs: 80_000, endReason: "next" },
    ]);
  });

  it("accepts a resent event without changing anything", () => {
    const walkthrough = applyAll(null, [startTakeEvent(0), shown(0, 0), answered(0, 20)]);
    for (const event of [startTakeEvent(0), shown(0, 0), answered(0, 20)]) {
      const result = applyEvent(walkthrough, event, START, QUESTION_COUNT);
      expect(result).toEqual({ ok: true, walkthrough, changed: false });
    }
  });

  it("refuses events out of order", () => {
    const opened = applyAll(null, [startTakeEvent(0)]);
    expect(rejection(null, shown(0, 0))).toMatch(/No recording/);
    expect(rejection(opened, shown(1, 0))).toMatch(/not the next question/);
    expect(rejection(opened, answered(0, 0))).toMatch(/not on screen/);

    const reading = applyAll(opened, [shown(0, 100)]);
    expect(rejection(reading, shown(1, 200))).toMatch(/still open/);
    expect(rejection(reading, ended(0, 200))).toMatch(/no answer yet/);
    expect(rejection(reading, answered(0, 50))).toMatch(/back in time/);
  });

  it("refuses events of an old take once a new one started", () => {
    const walkthrough = applyAll(null, [startTakeEvent(0), shown(0, 0), startTakeEvent(1)]);
    expect(rejection(walkthrough, shown(0, 0, 1))).toMatch(/not the current take/);
    expect(applyAll(walkthrough, [shown(0, 0, 2)]).questions).toEqual([expect.objectContaining({ index: 0, take: 2 })]);
  });

  it("submits only after all answers and then stays closed", () => {
    const partial = applyAll(null, [startTakeEvent(0), ...askAll().slice(0, -3)]);
    expect(rejection(partial, { type: "complete" })).toMatch(/Only 3 of 4/);

    const done = applyAll(partial, [...askAll().slice(-3), { type: "complete" }]);
    expect(done).toMatchObject({ status: "submitted", submittedAt: START.toISOString() });
    expect(applyEvent(done, { type: "complete" }, START, QUESTION_COUNT)).toEqual({ ok: true, walkthrough: done, changed: false });
    expect(rejection(done, startTakeEvent(1))).toMatch(/already submitted/);
    expect(rejection(done, shown(0, 0))).toMatch(/already submitted/);
  });

  it("closes a last answer cut short by a crash when the walkthrough submits", () => {
    const crashed = applyAll(null, [startTakeEvent(0), ...askAll().slice(0, -1)]);
    const done = applyAll(crashed, [{ type: "complete" }]);
    expect(done.questions.at(-1)).toMatchObject({ endedAtMs: null, endReason: "interrupted" });
  });

  it("never changes its input", () => {
    const walkthrough = applyAll(null, [startTakeEvent(0), shown(0, 0)]);
    const snapshot = structuredClone(walkthrough);
    applyAll(walkthrough, [answered(0, 20), ended(0, 40), startTakeEvent(1)]);
    expect(walkthrough).toEqual(snapshot);
  });
});

const left = (index: number, atMs: number, reason: "next" | "previous" | "time_up", take = 1): WalkthroughEvent => ({
  type: "question_ended",
  take,
  index,
  atMs,
  reason,
});

describe("going back to a question (Previous)", () => {
  const twoAnswered = (): Walkthrough =>
    applyAll(null, [startTakeEvent(0), shown(0, 0), answered(0, 20), ended(0, 50), shown(1, 50), answered(1, 70)]);

  it("stores a second visit of an answered question in the same take, after the one it left", () => {
    const back = applyAll(twoAnswered(), [left(1, 90, "previous"), shown(0, 90), answered(0, 90), left(0, 100, "next"), shown(1, 100)]);
    expect(back.questions.map((visit) => [visit.index, visit.shownAtMs, visit.answerStartedAtMs, visit.endedAtMs, visit.endReason])).toEqual([
      [0, 0, 20, 50, "next"],
      [1, 50, 70, 90, "previous"],
      [0, 90, 90, 100, "next"],
      [1, 100, null, null, null],
    ]);
    expect(progressOf(back).nextIndex).toBe(2);
  });

  it("lets Previous leave a question that was only being read; Next and time up still need an answer", () => {
    const reading = applyAll(twoAnswered(), [ended(1, 90), shown(2, 90)]);
    expect(rejection(reading, left(2, 95, "next"))).toMatch(/no answer yet/);
    expect(rejection(reading, left(2, 95, "time_up"))).toMatch(/no answer yet/);
    const back = applyAll(reading, [left(2, 95, "previous"), shown(1, 95)]);
    expect(back.questions.at(-2)).toEqual({ index: 2, take: 1, shownAtMs: 90, answerStartedAtMs: null, endedAtMs: 95, endReason: "previous" });
    expect(progressOf(back).nextIndex).toBe(2);
  });

  it("accepts every event of a revisit again without changing anything", () => {
    const events = [left(1, 90, "previous"), shown(0, 90), answered(0, 90), left(0, 100, "next")];
    const walkthrough = events.reduce((current, event) => {
      const next = applyAll(current, [event]);
      expect(applyEvent(next, event, START, QUESTION_COUNT)).toEqual({ ok: true, walkthrough: next, changed: false });
      return next;
    }, twoAnswered());
    expect(walkthrough.questions).toHaveLength(3);
  });

  it("refuses to skip ahead, and to go back to an answer from an earlier take", () => {
    const opened = twoAnswered();
    expect(rejection(applyAll(opened, [ended(1, 90)]), shown(3, 90))).toMatch(/Question 4 is not the next question/);
    const reloaded = applyAll(opened, [startTakeEvent(1), shown(2, 0, 2), answered(2, 20, 2), left(2, 30, "previous", 2)]);
    expect(rejection(reloaded, shown(1, 30, 2))).toMatch(/Question 2 was answered before take 2/);
  });

  it("keeps a closed visit that was only read when a new take starts, and drops the one being read", () => {
    const reading = applyAll(twoAnswered(), [ended(1, 90), shown(2, 90), left(2, 95, "previous"), shown(1, 95), answered(1, 95), ended(1, 99), shown(2, 99)]);
    const resumed = applyAll(reading, [startTakeEvent(1)]);
    expect(resumed.questions.map((visit) => [visit.index, visit.endReason])).toEqual([
      [0, "next"],
      [1, "next"],
      [2, "previous"],
      [1, "next"],
    ]);
    expect(progressOf(resumed).nextIndex).toBe(2);
  });

  it("stops at a ceiling of question changes, so a broken page cannot grow the record without end", () => {
    const flips = Array.from({ length: MAX_VISITS }, (_, visit) => visit).flatMap((visit): WalkthroughEvent[] => {
      const atMs = 100 + visit * 10;
      const from = visit % 2 === 0 ? 1 : 0;
      return [left(from, atMs, visit % 2 === 0 ? "previous" : "next"), shown(1 - from, atMs), answered(1 - from, atMs)];
    });
    const capped = flips.reduce<{ readonly walkthrough: Walkthrough; readonly reason: string | null }>(
      (state, event) => {
        if (state.reason !== null) return state;
        const result = applyEvent(state.walkthrough, event, START, QUESTION_COUNT);
        return result.ok ? { walkthrough: result.walkthrough, reason: null } : { walkthrough: state.walkthrough, reason: result.reason };
      },
      { walkthrough: twoAnswered(), reason: null },
    );
    expect(capped.reason).toMatch(`More than ${MAX_VISITS} question changes`);
    expect(capped.walkthrough.questions).toHaveLength(MAX_VISITS);
  });
});
