/**
 * The "what needs me" filters: Deadline < 24h, the candidates who have not
 * submitted and whose deadline ends within a day, and Stale > 5d, the ones invited more than five days ago
 * who never started. Choices in the Filter's "Needs a nudge" field. Pure.
 */
import { STALE_AFTER_DAYS } from "../admin/status.ts";
import type { Flag } from "./params.ts";
import type { SubmissionListRow } from "./row.ts";

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** "Deadline < 24h": a deadline this close and not yet passed. */
const DEADLINE_SOON_MS = DAY_MS;

type FlaggedRow = Pick<SubmissionListRow, "status" | "deadline" | "invitedAt">;

export function hasFlag(row: FlaggedRow, flag: Flag, now: Date): boolean {
  if (flag === "stale_5d") return row.status.key === "invited" && now.getTime() - Date.parse(row.invitedAt) > STALE_AFTER_DAYS * DAY_MS;
  const left = Date.parse(row.deadline) - now.getTime();
  return row.status.list === "not_started" && left > 0 && left <= DEADLINE_SOON_MS;
}
