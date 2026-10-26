/** The Submissions table's order: by date, name, role, status or decision, either way; ties go newest first. Pure. */
import { STATUS_CHIP_KEYS } from "../admin/list-status.ts";
import { DECISIONS } from "../decisions/schema.ts";
import type { SortColumn, SortDirection } from "./params.ts";
import type { SubmissionListRow } from "./row.ts";

type Compare = (a: SubmissionListRow, b: SubmissionListRow) => number;

const oldestFirst: Compare = (a, b) => Date.parse(a.activityAt) - Date.parse(b.activityAt);
/** The last word on a tie, so the order never depends on how the store listed the rows (the review's previous / next read the same order on every load). */
const byId: Compare = (a, b) => a.reviewId.localeCompare(b.reviewId);
/** By the submit; rows not submitted have no place in that order and go last either way. */
const submittedOldestFirst: Compare = (a, b) => Date.parse(a.submittedAt ?? "") - Date.parse(b.submittedAt ?? "");
const notSubmittedLast: Compare = (a, b) => Number(a.submittedAt === null) - Number(b.submittedAt === null);
/** A row without a submission has no decision ("—"): last either way when sorting by Decision. */
const noDecisionLast: Compare = (a, b) => Number(!a.hasSubmission) - Number(!b.hasSubmission);
/** Statuses in the chips' order (Not started, In progress, Review pending, Reviewed, Expired); decisions Pending, Advance, Reject. */
const byStatus: Compare = (a, b) => STATUS_CHIP_KEYS.indexOf(a.status.chip) - STATUS_CHIP_KEYS.indexOf(b.status.chip);
const byDecision: Compare = (a, b) => DECISIONS.indexOf(a.decision) - DECISIONS.indexOf(b.decision);
const byName: Compare = (a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" });
const byRole: Compare = (a, b) => a.roleTitle.localeCompare(b.roleTitle, "en", { sensitivity: "base" });

const ASCENDING: Readonly<Record<SortColumn, Compare>> = { submitted: submittedOldestFirst, candidate: byName, role: byRole, status: byStatus, decision: byDecision };

/** The comparator for a header and a direction; rows equal on it stay newest first (by their last activity). Sorting by Submitted keeps the not yet submitted last. */
export function orderOf(column: SortColumn, direction: SortDirection): Compare {
  const primary = ASCENDING[column];
  const sign = direction === "asc" ? 1 : -1;
  if (column === "submitted") return (a, b) => notSubmittedLast(a, b) || sign * (primary(a, b) || 0) || oldestFirst(b, a) || byId(a, b);
  if (column === "decision") return (a, b) => noDecisionLast(a, b) || sign * primary(a, b) || oldestFirst(b, a) || byId(a, b);
  return (a, b) => sign * primary(a, b) || oldestFirst(b, a) || byId(a, b);
}
