/** The review header's stat cards: started, submitted and time used, as short label, value and detail. Pure. */
import { formatClock, formatDay, formatTimeUsed } from "../submissions/format.ts";
import type { SessionFacts } from "./session-facts.ts";

export interface SessionStat {
  readonly label: string;
  /** The big line: "Oct 23, 2026", "28m 40s", or a dash while there is nothing yet. */
  readonly value: string;
  /** The small line under it: "9:05 AM PDT", "of 30 min". */
  readonly detail: string | null;
}

export const STAT_LABELS = { started: "Started", submitted: "Submitted", timeUsed: "Time used" } as const;
export const NOT_YET = "—";
export const TIME_RAN_OUT = "time ran out";

function dateStat(label: string, iso: string | null, note: string | null): SessionStat {
  if (iso === null) return { label, value: NOT_YET, detail: null };
  const clock = formatClock(iso);
  return { label, value: formatDay(iso), detail: note === null ? clock : `${clock}, ${note}` };
}

export function sessionStats(facts: SessionFacts): readonly SessionStat[] {
  const time = formatTimeUsed(facts.timeUsedMs, facts.timeLimitMs);
  return [
    dateStat(STAT_LABELS.started, facts.startedAt, null),
    dateStat(STAT_LABELS.submitted, facts.submittedAt, facts.submittedByTimeUp ? TIME_RAN_OUT : null),
    { label: STAT_LABELS.timeUsed, value: time.used ?? NOT_YET, detail: time.used === null ? null : `of ${time.limit}` },
  ];
}
