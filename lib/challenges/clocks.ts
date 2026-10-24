/** A challenge's clocks, with the shorter ones tests and Previews set through env. Pure. */
import { MINUTE_MS, SECOND_MS } from "../invite/timer.ts";
import { BREATHER_SECONDS, EXPLORE_SECONDS, type WalkthroughTiming } from "../walkthrough/timing.ts";
import { challengeOf } from "./registry.ts";
import type { Challenge } from "./schema.ts";

/** Env overrides (lib/config.ts): unset means the challenge's own value. */
export interface ClockOverrides {
  readonly timeLimitMs?: number;
  readonly breatherMs?: number;
  readonly exploreMs?: number;
  readonly readMs?: number;
  /** One answer time for every question. */
  readonly answerMs?: number;
}

export const NO_OVERRIDES: ClockOverrides = {};

/** The assessment clock. An override can only shorten it, so the sandbox always outlives the clock. */
export function challengeTimeLimitMs(challenge: Challenge, overrides: ClockOverrides): number {
  const ownMs = challenge.timeLimitMinutes * MINUTE_MS;
  return overrides.timeLimitMs === undefined ? ownMs : Math.min(overrides.timeLimitMs, ownMs);
}

/** Breather and explore time are the same for every challenge; read and answer times are the challenge's. */
export function challengeTiming(challenge: Challenge, overrides: ClockOverrides): WalkthroughTiming {
  return {
    breatherMs: overrides.breatherMs ?? BREATHER_SECONDS * SECOND_MS,
    exploreMs: overrides.exploreMs ?? EXPLORE_SECONDS * SECOND_MS,
    readMs: overrides.readMs ?? challenge.readSeconds * SECOND_MS,
    answerMs: challenge.questions.map((question) => overrides.answerMs ?? question.answerSeconds * SECOND_MS),
  };
}

/** What a page needs about an invite's challenge: its settings and its clocks. */
export interface ChallengeSetup {
  readonly challenge: Challenge;
  readonly timeLimitMs: number;
  readonly timing: WalkthroughTiming;
}

/** Throws UnknownChallengeError for an id this app does not have. */
export function challengeSetup(challengeId: string, overrides: ClockOverrides): ChallengeSetup {
  const challenge = challengeOf(challengeId);
  return { challenge, timeLimitMs: challengeTimeLimitMs(challenge, overrides), timing: challengeTiming(challenge, overrides) };
}

/** Deps.timeLimitMsOf for these overrides: each challenge's own limit, or the shorter override. */
export function timeLimitsWith(overrides: ClockOverrides): (challengeId: string) => number {
  return (challengeId) => challengeTimeLimitMs(challengeOf(challengeId), overrides);
}
