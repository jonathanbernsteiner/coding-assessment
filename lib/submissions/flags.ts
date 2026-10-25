import { STALE_AFTER_DAYS } from "../admin/status.ts";
import type { Flag } from "./params.ts";
import type { SubmissionListRow } from "./row.ts";

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** "Deadline < 24h": a deadline this close and not yet passed. */
const DEADLINE_SOON_MS = DAY_MS;

export const FLAG_LABELS: Readonly<Record<Flag, string>> = { deadline_24h: "Deadline < 24h", stale_5d: "Stale > 5d" };
export const FLAG_HINTS: Readonly<Record<Flag, string>> = {
  deadline_24h: "Not submitted yet and the deadline ends within a day",
  stale_5d: `Invited more than ${STALE_AFTER_DAYS} days ago and not started`,
};

type FlaggedRow = Pick<SubmissionListRow, "status" | "deadline" | "invitedAt">;

export function hasFlag(row: FlaggedRow, flag: Flag, now: Date): boolean {
  if (flag === "stale_5d") return row.status.key === "invited" && now.getTime() - Date.parse(row.invitedAt) > STALE_AFTER_DAYS * DAY_MS;
  const left = Date.parse(row.deadline) - now.getTime();
  return row.status.list === "not_started" && left > 0 && left <= DEADLINE_SOON_MS;
}

export type FlagCounts = Readonly<Record<Flag, number>>;

/** How many rows carry each flag (the caller leaves the hidden withdrawn out). */
export const flagCounts = (rows: readonly FlaggedRow[], now: Date): FlagCounts => ({
  deadline_24h: rows.filter((row) => hasFlag(row, "deadline_24h", now)).length,
  stale_5d: rows.filter((row) => hasFlag(row, "stale_5d", now)).length,
});
