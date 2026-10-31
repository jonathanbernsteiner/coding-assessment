import { describe, expect, it } from "vitest";
import {
  endsAtMs,
  formatRemaining,
  formatTimeLimit,
  isTimeUp,
  MINUTE_MS,
  remainingMs,
  SECOND_MS,
} from "../lib/invite/timer.ts";

const STARTED = "2026-10-23T16:00:00.000Z";
const LIMIT = 30 * MINUTE_MS;
const at = (offsetMs: number) => new Date(Date.parse(STARTED) + offsetMs);

describe("timer", () => {
  it("ends exactly one time limit after the start", () => {
    expect(new Date(endsAtMs(STARTED, LIMIT)).toISOString()).toBe("2026-10-23T16:30:00.000Z");
  });

  it("counts down from the full limit", () => {
    expect(remainingMs(STARTED, at(0), LIMIT)).toBe(LIMIT);
    expect(remainingMs(STARTED, at(10 * MINUTE_MS), LIMIT)).toBe(20 * MINUTE_MS);
  });

  it("never goes below zero", () => {
    expect(remainingMs(STARTED, at(LIMIT + 5 * MINUTE_MS), LIMIT)).toBe(0);
  });

  it("is up at the limit, not a millisecond before", () => {
    expect(isTimeUp(STARTED, at(LIMIT - 1), LIMIT)).toBe(false);
    expect(isTimeUp(STARTED, at(LIMIT), LIMIT)).toBe(true);
  });

  it("formats hours, minutes and seconds and rounds partial seconds up", () => {
    expect(formatRemaining(LIMIT)).toBe("0h 30m 0s");
    expect(formatRemaining(LIMIT - 1)).toBe("0h 30m 0s");
    expect(formatRemaining(LIMIT - SECOND_MS)).toBe("0h 29m 59s");
    expect(formatRemaining(90 * MINUTE_MS + 5 * SECOND_MS)).toBe("1h 30m 5s");
    expect(formatRemaining(1)).toBe("0h 0m 1s");
    expect(formatRemaining(0)).toBe("0h 0m 0s");
    expect(formatRemaining(-5_000)).toBe("0h 0m 0s");
  });

  it("formats the time limit for the header", () => {
    expect(formatTimeLimit(LIMIT)).toBe("30 min");
    expect(formatTimeLimit(45 * SECOND_MS)).toBe("45 sec");
  });
});
