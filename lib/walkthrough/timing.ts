import { SECOND_MS } from "../invite/timer.ts";

/** "The next page opens in" on the intro page before the record page opens by itself. */
export const BREATHER_SECONDS = 60;
/** Explore time on the record page before recording starts by itself. */
export const EXPLORE_SECONDS = 60;

/**
 * Every walkthrough clock, in milliseconds: the constants above plus the challenge's read and
 * answer times (lib/challenges/clocks.ts), shortened through env for tests.
 */
export interface WalkthroughTiming {
  readonly breatherMs: number;
  readonly exploreMs: number;
  readonly readMs: number;
  /** Answer time per question, in question order: one entry per question of the challenge. */
  readonly answerMs: readonly number[];
}

/** How many questions the walkthrough asks: one answer time each. */
export function questionCountOf(timing: Pick<WalkthroughTiming, "answerMs">): number {
  return timing.answerMs.length;
}

const SECONDS_PER_MINUTE = 60;
const PAD_LENGTH = 2;

/** "4:00", "0:07": the countdown format of the walkthrough clocks. Rounds up so 0:00 means really over. */
export function formatClock(ms: number): string {
  const totalSeconds = Math.ceil(Math.max(0, ms) / SECOND_MS);
  const minutes = Math.floor(totalSeconds / SECONDS_PER_MINUTE);
  const seconds = String(totalSeconds % SECONDS_PER_MINUTE).padStart(PAD_LENGTH, "0");
  return `${minutes}:${seconds}`;
}

/** "46s": the breather's countdown on its button. Rounds up so 0s means really over. */
export function formatSeconds(ms: number): string {
  return `${Math.ceil(Math.max(0, ms) / SECOND_MS)}s`;
}

/** "0:42", "12:05": time since the recording started. Rounds down so a second counts once it is over. */
export function formatElapsed(ms: number): string {
  const totalSeconds = Math.floor(Math.max(0, ms) / SECOND_MS);
  const seconds = String(totalSeconds % SECONDS_PER_MINUTE).padStart(PAD_LENGTH, "0");
  return `${Math.floor(totalSeconds / SECONDS_PER_MINUTE)}:${seconds}`;
}

/** The shortest answer time: the "at least" of "at least 1 minute to respond to each question". */
export function shortestAnswerMs(timing: Pick<WalkthroughTiming, "answerMs">): number {
  return Math.min(...timing.answerMs);
}

/** "20 seconds", "1 second", "2 minutes": durations in running text. */
export function formatDuration(ms: number): string {
  const seconds = Math.round(ms / SECOND_MS);
  if (seconds >= SECONDS_PER_MINUTE && seconds % SECONDS_PER_MINUTE === 0) {
    const minutes = seconds / SECONDS_PER_MINUTE;
    return `${minutes} minute${minutes === 1 ? "" : "s"}`;
  }
  return `${seconds} second${seconds === 1 ? "" : "s"}`;
}
