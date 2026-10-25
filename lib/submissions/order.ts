/** The Submissions table's order: by date, name, status or decision, either way; ties go newest first. Pure. */
import { STATUS_CHIP_KEYS } from "../admin/list-status.ts";
import { DECISIONS } from "../decisions/schema.ts";
import type { SortColumn, SortDirection } from "./params.ts";
import type { SubmissionListRow } from "./row.ts";

type Compare = (a: SubmissionListRow, b: SubmissionListRow) => number;

const oldestFirst: Compare = (a, b) => Date.parse(a.activityAt) - Date.parse(b.activityAt);
/** Statuses in the chips' order (Not started, In progress, Review pending, Reviewed, Expired); decisions Pending, Advance, Reject. */
const byStatus: Compare = (a, b) => STATUS_CHIP_KEYS.indexOf(a.status.chip) - STATUS_CHIP_KEYS.indexOf(b.status.chip);
const byDecision: Compare = (a, b) => DECISIONS.indexOf(a.decision) - DECISIONS.indexOf(b.decision);
const byName: Compare = (a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" });

const ASCENDING: Readonly<Record<SortColumn, Compare>> = { submitted: oldestFirst, candidate: byName, status: byStatus, decision: byDecision };

/** The comparator for a header and a direction; rows equal on it stay newest first. */
export function orderOf(column: SortColumn, direction: SortDirection): Compare {
  const primary = ASCENDING[column];
  const sign = direction === "asc" ? 1 : -1;
  return (a, b) => sign * primary(a, b) || oldestFirst(b, a);
}
