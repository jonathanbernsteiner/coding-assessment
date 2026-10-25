/** Durations as the review header shows them. Dates and times come from lib/format/dates.ts. Pure. */
import { formatTimeLimit } from "../invite/timer.ts";
import { formatMinutes } from "../review/session-facts.ts";

export interface TimeUsed {
  /** "28m 40s", or null while the clock never started. */
  readonly used: string | null;
  /** "30 min" */
  readonly limit: string;
}

export function formatTimeUsed(usedMs: number | null, limitMs: number): TimeUsed {
  return { used: usedMs === null ? null : formatMinutes(usedMs), limit: formatTimeLimit(limitMs) };
}
