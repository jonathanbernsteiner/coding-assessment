import type { DecisionKey } from "../decisions/schema.ts";
import { parseSubmissionsQuery } from "../submissions/query.ts";
import { querySubmissions } from "../submissions/query.ts";
import { DEFAULT_QUERY, SUBMISSIONS_PATH, type SubmissionsQuery, submissionsHref } from "../submissions/params.ts";
import type { SubmissionListRow } from "../submissions/row.ts";
import { reviewPath } from "./tabs.ts";

export interface ListContext {
  /** The list's query as it travels in the review links; "" for the plain list. */
  readonly from: string;
  readonly query: SubmissionsQuery;
  /** Close: the list again, its search, filters, sort and page as they were. */
  readonly closeHref: string;
}

/** One candidate of the walk: who, their decision, and the link to their review. */
export interface WalkEntry {
  readonly reviewId: string;
  readonly name: string;
  readonly decision: DecisionKey;
  readonly href: string;
}

export interface ReviewWalk {
  /** Every candidate of the list with a review, in the list's order (the switcher lists the others). */
  readonly entries: readonly WalkEntry[];
  /** 1-based; null when the open candidate is not in the list. */
  readonly position: number | null;
  readonly total: number;
  readonly previous: WalkEntry | null;
  readonly next: WalkEntry | null;
}

const MAX_FROM_LENGTH = 2_000;

/** The list context of a review URL's `from`; anything unreadable is the plain list. */
export function listContextOf(rawFrom: unknown): ListContext {
  const from = typeof rawFrom === "string" && rawFrom.length <= MAX_FROM_LENGTH ? rawFrom.replace(/^\?/u, "") : "";
  const query = parseSubmissionsQuery(Object.fromEntries(new URLSearchParams(from)));
  const closeHref = submissionsHref(query);
  // Travel only what the list itself would write, so a hand-made `from` cannot carry anything else.
  const clean = closeHref === SUBMISSIONS_PATH ? "" : closeHref.slice(SUBMISSIONS_PATH.length + 1);
  return { from: clean, query, closeHref };
}

/** The `from` a Submissions table on `query` puts on its review links. */
export const fromOfQuery = (query: SubmissionsQuery): string => listContextOf(submissionsHref(query).slice(SUBMISSIONS_PATH.length + 1)).from;

/** The Submissions table's rows with their review links carrying the list's query, for previous / next and Close. */
export function rowsWithListContext(rows: readonly SubmissionListRow[], query: SubmissionsQuery): readonly SubmissionListRow[] {
  const from = fromOfQuery(query);
  if (from === "") return rows;
  return rows.map((row) => (row.reviewHref === null ? row : { ...row, reviewHref: reviewPath(row.reviewId, "overview", { from }) }));
}

/** Every row matching the list's search and filters, in its sort, over all its pages. */
function orderedRows(rows: readonly SubmissionListRow[], query: SubmissionsQuery, now: Date): readonly SubmissionListRow[] {
  const first = querySubmissions(rows, { ...query, page: 1 }, now);
  const rest = Array.from({ length: first.pageCount - 1 }, (_, index) => querySubmissions(rows, { ...query, page: index + 2 }, now).rows);
  return [first.rows, ...rest].flat();
}

function walkOf(rows: readonly SubmissionListRow[], currentReviewId: string, hrefOf: (reviewId: string) => string): ReviewWalk {
  const entries = rows.filter((row) => row.reviewHref !== null).map((row) => ({ reviewId: row.reviewId, name: row.name, decision: row.decision, href: hrefOf(row.reviewId) }));
  const index = entries.findIndex((entry) => entry.reviewId === currentReviewId);
  const at = (position: number) => entries[position] ?? null;
  if (index === -1) return { entries, position: null, total: entries.length, previous: null, next: null };
  return { entries, position: index + 1, total: entries.length, previous: index === 0 ? null : at(index - 1), next: at(index + 1) };
}

/**
 * The candidates before and after the open one in the list the reviewer came from. When the open one
 * is not in that list (its filters leave them out, or they came from elsewhere), the plain list is walked.
 */
export function reviewWalk(rows: readonly SubmissionListRow[], context: ListContext, currentReviewId: string, now: Date, hrefOf: (reviewId: string, from: string) => string): ReviewWalk {
  const inList = walkOf(orderedRows(rows, context.query, now), currentReviewId, (reviewId) => hrefOf(reviewId, context.from));
  if (inList.position !== null) return inList;
  return walkOf(orderedRows(rows, DEFAULT_QUERY, now), currentReviewId, (reviewId) => hrefOf(reviewId, ""));
}
