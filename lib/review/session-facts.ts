/** The header facts of a review page: when the candidate started and submitted, and how long it took. Pure. */
import type { Invite } from "../invite/schema.ts";

export interface SessionFacts {
  /** When the candidate first entered the workspace and the clock started; null before that. */
  readonly startedAt: string | null;
  readonly submittedAt: string | null;
  /** Clock time used, never more than the limit (an automatic submit can land a little after it). */
  readonly timeUsedMs: number | null;
  readonly timeLimitMs: number;
  /** True when the clock ran out rather than the candidate pressing Submit. */
  readonly submittedByTimeUp: boolean;
  readonly stoppedAt?: string | null;
}

/** Null while the clock never started (the candidate never entered the workspace). */
const usedBetween = (fromIso: string | null, to: Date, limitMs: number) =>
  fromIso === null ? null : Math.min(limitMs, Math.max(0, to.getTime() - Date.parse(fromIso)));

export function sessionFacts(invite: Invite, timeLimitMs: number, now: Date): SessionFacts {
  const { state } = invite;
  const none = { startedAt: null, submittedAt: null, timeUsedMs: null, timeLimitMs, submittedByTimeUp: false };
  switch (state.status) {
    case "uploaded":
    case "invited":
    case "booting":
      return none;
    case "active":
    case "resetting":
    case "submitting": {
      const stoppedAt = invite.withdrawn?.at ?? null;
      return { ...none, startedAt: state.startedAt, timeUsedMs: usedBetween(state.startedAt, stoppedAt === null ? now : new Date(stoppedAt), timeLimitMs), stoppedAt };
    }
    case "submitted":
      return {
        startedAt: state.startedAt,
        submittedAt: state.submittedAt,
        timeUsedMs: usedBetween(state.startedAt, new Date(state.submittedAt), timeLimitMs),
        timeLimitMs,
        submittedByTimeUp: state.reason === "time_up",
      };
  }
}

const MS_PER_SECOND = 1_000;
const SECONDS_PER_MINUTE = 60;

/** "28m 10s", "30m" */
export function formatMinutes(ms: number): string {
  const total = Math.round(ms / MS_PER_SECOND);
  const minutes = Math.floor(total / SECONDS_PER_MINUTE);
  const seconds = total % SECONDS_PER_MINUTE;
  return seconds === 0 ? `${minutes}m` : `${minutes}m ${seconds}s`;
}
