/** Live activity asks one at a time: a tab shown again while an ask is on its way starts no second loop (components/capture/use-capture.ts). */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CAPTURE_REFRESH_MS, type CaptureState, startCapturePolling } from "../components/capture/use-capture.ts";

const LIVE: CaptureState = { kind: "answer", answer: { status: "unavailable", message: "Reading the workspace…" } };
const FINAL: CaptureState = { kind: "answer", answer: { status: "unavailable", message: "Withdrawn.", isFinal: true } };

interface Harness {
  readonly asks: number;
  readonly answers: readonly CaptureState[];
  /** Resolves the oldest ask still on its way. */
  answer(state: CaptureState): Promise<void>;
  show(isVisible: boolean): void;
  readonly stop: () => void;
}

function harness(): Harness {
  let visible = true;
  let listener: () => void = () => undefined;
  const pending: Array<(state: CaptureState) => void> = [];
  const state = { asks: 0, answers: [] as CaptureState[] };
  const stop = startCapturePolling({
    ask: () => {
      state.asks += 1;
      return new Promise((resolve) => pending.push(resolve));
    },
    onState: (next) => state.answers.push(next),
    isVisible: () => visible,
    watchVisibility: (next) => {
      listener = next;
      return () => undefined;
    },
  });
  return {
    get asks() {
      return state.asks;
    },
    get answers() {
      return state.answers;
    },
    async answer(next) {
      pending.shift()?.(next);
      await vi.advanceTimersByTimeAsync(0);
    },
    show(isVisible) {
      visible = isVisible;
      listener();
    },
    stop,
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("startCapturePolling", () => {
  it("asks again every CAPTURE_REFRESH_MS after the answer came", async () => {
    const poll = harness();
    expect(poll.asks).toBe(1);
    await poll.answer(LIVE);
    await vi.advanceTimersByTimeAsync(CAPTURE_REFRESH_MS - 1);
    expect(poll.asks).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(poll.asks).toBe(2);
    poll.stop();
  });

  it("starts no second loop when the tab is shown again while an ask is on its way", async () => {
    const poll = harness();
    await poll.answer(LIVE);
    await vi.advanceTimersByTimeAsync(CAPTURE_REFRESH_MS);
    expect(poll.asks).toBe(2);
    poll.show(false);
    poll.show(true);
    expect(poll.asks).toBe(2);
    for (const expected of [3, 4]) {
      await poll.answer(LIVE);
      await vi.advanceTimersByTimeAsync(CAPTURE_REFRESH_MS);
      expect(poll.asks).toBe(expected);
    }
    poll.stop();
  });

  it("asks at once when the tab is shown again between asks, and keeps one loop", async () => {
    const poll = harness();
    await poll.answer(LIVE);
    poll.show(false);
    poll.show(true);
    expect(poll.asks).toBe(2);
    await poll.answer(LIVE);
    await vi.advanceTimersByTimeAsync(CAPTURE_REFRESH_MS);
    expect(poll.asks).toBe(3);
    poll.stop();
  });

  it("stops after a final answer, also when the tab is shown again", async () => {
    const poll = harness();
    await poll.answer(FINAL);
    poll.show(false);
    poll.show(true);
    await vi.advanceTimersByTimeAsync(CAPTURE_REFRESH_MS * 2);
    expect(poll.asks).toBe(1);
    expect(poll.answers).toEqual([FINAL]);
  });

  it("drops the answer of an ask still on its way when stopped", async () => {
    const poll = harness();
    poll.stop();
    await poll.answer(LIVE);
    expect(poll.answers).toEqual([]);
    await vi.advanceTimersByTimeAsync(CAPTURE_REFRESH_MS * 2);
    expect(poll.asks).toBe(1);
  });
});
