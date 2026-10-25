import type { DecisionKey } from "../decisions/schema.ts";
import { DEFAULT_QUERY, SUBMISSIONS_PATH, type SubmissionsQuery, submissionsHref } from "../submissions/params.ts";
import { listQueryOf, matchingSubmissions } from "../submissions/query.ts";
import type { SubmissionListRow } from "../submissions/row.ts";
import { PLAIN_LIST, type ReviewList } from "./tabs.ts";

export interface ListContext extends ReviewList {
  readonly query: SubmissionsQuery;
  /** Close: the board, or the list again with its search, filters, sort and page as they were. */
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
  /** Every candidate of the list whose review opens, in the list's order (the switcher lists the others). */
  readonly entries: readonly WalkEntry[];
  /** Every row of the list, the ones that never started (no review to open) included. */
  readonly listTotal: number;
  /** 1-based; null when the open candidate is not in the list. */
  readonly position: number | null;
  readonly total: number;
  readonly previous: WalkEntry | null;
  readonly next: WalkEntry | null;
}

const MAX_PARAM_LENGTH = 2_000;
/** An app path under /r/ and nothing else: no scheme, no host, no "//", no backslash, no dot segments. */
const SAFE_BACK = /^\/r\/[A-Za-z0-9_\-/]*$/u;

const text = (raw: unknown): string | null => (typeof raw === "string" && raw.length <= MAX_PARAM_LENGTH ? raw : null);

/** `back` when it is a plain app path under /r/ (never another site); null otherwise. */
export function safeBackOf(raw: unknown): string | null {
  const value = text(raw);
  return value !== null && SAFE_BACK.test(value) && !value.includes("//") ? value : null;
}

/** The list context of a review URL's `from` and `back`; anything unreadable is the plain list. */
export function listContextOf(rawFrom: unknown, rawBack: unknown = undefined): ListContext {
  const query = listQueryOf(text(rawFrom)?.replace(/^\?/u, "") ?? undefined);
  const listHref = submissionsHref(query);
  // Travel only what the list itself writes, so a hand-made `from` carries nothing else.
  const from = listHref === SUBMISSIONS_PATH ? "" : (listHref.split("?")[1] ?? "");
  const back = safeBackOf(rawBack);
  return { from, back, query, closeHref: back ?? listHref };
}

function walkOf(rows: readonly SubmissionListRow[], currentReviewId: string, canOpen: (reviewId: string) => boolean, hrefOf: (reviewId: string) => string): ReviewWalk {
  const entries = rows.filter((row) => row.reviewHref !== null && canOpen(row.reviewId)).map((row) => ({ reviewId: row.reviewId, name: row.name, decision: row.decision, href: hrefOf(row.reviewId) }));
  const index = entries.findIndex((entry) => entry.reviewId === currentReviewId);
  const base = { entries, listTotal: rows.length, total: entries.length };
  if (index === -1) return { ...base, position: null, previous: null, next: null };
  return { ...base, position: index + 1, previous: entries[index - 1] ?? null, next: entries[index + 1] ?? null };
}

/**
 * The candidates before and after the open one in the list the reviewer came from, counting only the
 * reviews that open (`canOpen`: the candidate started; a row that never started has nothing to show). When
 * the open one is not in that list (its filters leave them out, or they came from elsewhere), the plain list is walked.
 */
export function reviewWalk(
  rows: readonly SubmissionListRow[],
  context: ListContext,
  currentReviewId: string,
  now: Date,
  hrefOf: (reviewId: string, list: ReviewList) => string,
  canOpen: (reviewId: string) => boolean = () => true,
): ReviewWalk {
  const inList = walkOf(matchingSubmissions(rows, context.query, now), currentReviewId, canOpen, (reviewId) => hrefOf(reviewId, { from: context.from, back: context.back }));
  if (inList.position !== null) return inList;
  return walkOf(matchingSubmissions(rows, DEFAULT_QUERY, now), currentReviewId, canOpen, (reviewId) => hrefOf(reviewId, PLAIN_LIST));
}
