/**
 * The list a reviewer opened a review from (previous / next and "10/46" follow the
 * list you came from, and its Close goes back there). The Submissions table and the role board link to
 * a review with the list's query in `from` and, from a board, the board's path in `back` (see
 * lib/submissions/params.ts reviewLinkOf, boardReviewLinkOf); the review walks that list's rows in its
 * order and filter (matchingSubmissions; from a role board in the board's order), and Close opens the
 * list (or the board) again as it was. Pure.
 */
import { LIST_STATUSES, type StatusView } from "../admin/list-status.ts";
import { ROLES_PATH } from "../challenges/roles.ts";
import { orderOf } from "../submissions/order.ts";
import { SUBMISSIONS_PATH, type SubmissionsQuery, submissionsHref } from "../submissions/params.ts";
import { listQueryOf, matchingSubmissions } from "../submissions/query.ts";
import type { SubmissionListRow } from "../submissions/row.ts";
import type { ReviewList } from "./tabs.ts";

export interface ListContext extends ReviewList {
  readonly query: SubmissionsQuery;
  /** "board" when the review was opened from a role board: previous / next follow the board, column by column. */
  readonly order: "list" | "board";
  /** Close: the board, or the list again with its search, filters, sort and page as they were. */
  readonly closeHref: string;
}

/** One candidate of the walk: who, their status (the lists' chip), and the link to their review. */
export interface WalkEntry {
  readonly reviewId: string;
  readonly name: string;
  readonly status: StatusView;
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
  return { from, back, query, order: back !== null && isRoleBoard(back) ? "board" : "list", closeHref: back ?? listHref };
}

/** A role board's path, "/r/roles/<id>" (not its Settings tab). */
const isRoleBoard = (path: string) => path.startsWith(`${ROLES_PATH}/`) && !path.slice(ROLES_PATH.length + 1).includes("/");

type Compare = (a: SubmissionListRow, b: SubmissionListRow) => number;

/** The role board's order (lib/admin/board.ts boardOf): its columns left to right, newest first in each (the submit, else the invite); ties by review id. */
const boardOrder: Compare = (a, b) =>
  LIST_STATUSES.indexOf(a.status.list) - LIST_STATUSES.indexOf(b.status.list) || Date.parse(b.submittedAt ?? b.invitedAt) - Date.parse(a.submittedAt ?? a.invitedAt) || a.reviewId.localeCompare(b.reviewId);

function walkOf(rows: readonly SubmissionListRow[], currentReviewId: string, canOpen: (reviewId: string) => boolean, hrefOf: (reviewId: string) => string): ReviewWalk {
  const entries = rows.filter((row) => row.reviewHref !== null && canOpen(row.reviewId)).map((row) => ({ reviewId: row.reviewId, name: row.name, status: row.status, href: hrefOf(row.reviewId) }));
  const index = entries.findIndex((entry) => entry.reviewId === currentReviewId);
  const base = { entries, listTotal: rows.length, total: entries.length };
  if (index === -1) return { ...base, position: null, previous: null, next: null };
  return { ...base, position: index + 1, previous: entries[index - 1] ?? null, next: entries[index + 1] ?? null };
}

/**
 * The candidates before and after the open one in the list the reviewer came from, counting only the
 * reviews that open (`canOpen`: the candidate started; a row that never started has nothing to show).
 * The open one stays in that list when its filters leave them out (a decision just taken them out of the
 * Review pending tile), at their place in its order, and `from` stays, until the reviewer moves on.
 * Opened from elsewhere, the plain list is walked.
 */
export function reviewWalk(
  rows: readonly SubmissionListRow[],
  context: ListContext,
  currentReviewId: string,
  now: Date,
  hrefOf: (reviewId: string, list: ReviewList) => string,
  canOpen: (reviewId: string) => boolean = () => true,
): ReviewWalk {
  const listed = matchingSubmissions(rows, context.query, now);
  const open = rows.find((row) => row.reviewId === currentReviewId);
  const order = context.order === "board" ? boardOrder : orderOf(context.query.sort, context.query.dir);
  const kept = open === undefined || listed.includes(open) ? listed : [...listed, open];
  return walkOf(kept.toSorted(order), currentReviewId, canOpen, (reviewId) => hrefOf(reviewId, { from: context.from, back: context.back }));
}
