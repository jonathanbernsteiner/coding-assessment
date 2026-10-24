/** Dates and durations as the Submissions table and the review header show them, in Pacific time like the deadline. Pure. */
import { DEADLINE_TIME_ZONE, formatDeadlineDay } from "../invite/deadline.ts";
import { formatTimeLimit } from "../invite/timer.ts";
import { formatMinutes } from "../review/session-facts.ts";

const clockFormatter = new Intl.DateTimeFormat("en-US", { timeZone: DEADLINE_TIME_ZONE, hour: "numeric", minute: "2-digit", timeZoneName: "short" });
const shortFormatter = new Intl.DateTimeFormat("en-US", { timeZone: DEADLINE_TIME_ZONE, month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" });

/** "Oct 23, 2026" */
export const formatDay = (iso: string) => formatDeadlineDay(new Date(iso));

/** "9:33 AM PDT" */
export const formatClock = (iso: string) => clockFormatter.format(new Date(iso));

/** "Oct 23, 9:33 AM PDT": one table cell. */
export const formatShortDateTime = (iso: string) => shortFormatter.format(new Date(iso));

export interface TimeUsed {
  /** "28m 40s", or null while the clock never started. */
  readonly used: string | null;
  /** "30 min" */
  readonly limit: string;
}

export function formatTimeUsed(usedMs: number | null, limitMs: number): TimeUsed {
  return { used: usedMs === null ? null : formatMinutes(usedMs), limit: formatTimeLimit(limitMs) };
}
