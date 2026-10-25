/**
 * The Submissions table's URL: which search, filters, sort and page it shows. Pure and light (no
 * challenge files), so the browser's filter bar builds the same links as the server.
 */
import type { StatusFilter } from "../admin/status-filter.ts";
import { DECISIONS, type DecisionKey } from "../decisions/schema.ts";
import { DEFAULT_TILE, type Tile } from "./tiles.ts";

export { isStatusFilter, STATUS_FILTERS, type StatusFilter } from "../admin/status-filter.ts";

export const SUBMISSIONS_PATH = "/r/submissions";
/** The CSV of every row the filters let through (app/r/submissions/export/route.ts). */
export const SUBMISSIONS_EXPORT_PATH = "/r/submissions/export";
export const PAGE_SIZE = 50;
/** Ticked filter values travel as one comma separated parameter: ?status=review_pending,reviewed */
export const LIST_SEPARATOR = ",";

/** The team's decision on a row: Pending (nothing set yet), Advance or Reject. */
export const DECISION_FILTERS = DECISIONS;
export type DecisionFilter = DecisionKey;

/** "Any time" or the last N days, counted back from now. */
export const DATE_RANGES = { any: null, "7d": 7, "30d": 30, "90d": 90 } as const satisfies Readonly<Record<string, number | null>>;
export type DateRange = keyof typeof DATE_RANGES;
export const DATE_RANGE_KEYS = Object.keys(DATE_RANGES) as [DateRange, ...DateRange[]];

export const SORT_COLUMNS = ["submitted", "candidate", "status", "decision"] as const;
export type SortColumn = (typeof SORT_COLUMNS)[number];
export const SORT_DIRECTIONS = ["asc", "desc"] as const;
export type SortDirection = (typeof SORT_DIRECTIONS)[number];
/** A header's first click: the newest date first, names and statuses from the top of their order. */
export const FIRST_DIRECTION: Readonly<Record<SortColumn, SortDirection>> = { submitted: "desc", candidate: "asc", status: "asc", decision: "asc" };

export const FLAGS = ["deadline_24h", "stale_5d"] as const;
export type Flag = (typeof FLAGS)[number];

export const FILTER_GROUPS = ["challenge", "role", "status", "decision", "reviewer"] as const;
export type FilterGroupId = (typeof FILTER_GROUPS)[number];

export interface SubmissionsQuery {
  /** Part of a name or email. */
  readonly q: string;
  /** Challenge ids. */
  readonly challenge: readonly string[];
  /** Role ids. */
  readonly role: readonly string[];
  readonly status: readonly StatusFilter[];
  readonly decision: readonly DecisionFilter[];
  /** Team member ids: whoever set the decision or wrote a note. */
  readonly reviewer: readonly string[];
  readonly date: DateRange;
  /** The status tile above the table (tiles.ts); "all" means none. */
  readonly tile: Tile;
  /** Deadline < 24h or Stale > 5d; null for none. */
  readonly flag: Flag | null;
  readonly sort: SortColumn;
  readonly dir: SortDirection;
  /** 1-based. */
  readonly page: number;
}

export const DEFAULT_QUERY: SubmissionsQuery = { q: "", challenge: [], role: [], status: [], decision: [], reviewer: [], date: "any", tile: DEFAULT_TILE, flag: null, sort: "submitted", dir: "desc", page: 1 };

/** The query's URL parameters, leaving out every default, so the plain list stays /r/submissions. */
export function changedParams(query: SubmissionsQuery): readonly (readonly [string, string])[] {
  const lists = FILTER_GROUPS.filter((group) => query[group].length > 0).map((group) => [group, query[group].join(LIST_SEPARATOR)] as const);
  const singles = (["date", "tile", "flag", "sort", "dir", "page"] as const).filter((key) => query[key] !== DEFAULT_QUERY[key]).map((key) => [key, String(query[key])] as const);
  return [...(query.q === "" ? [] : [["q", query.q] as const]), ...lists, ...singles];
}

export function hrefWith(path: string, params: readonly (readonly [string, string])[]): string {
  const search = new URLSearchParams(params.map(([key, value]) => [key, value])).toString();
  return search === "" ? path : `${path}?${search}`;
}

export const submissionsHref = (query: SubmissionsQuery): string => hrefWith(SUBMISSIONS_PATH, changedParams(query));

/** The CSV of what the table shows, every page of it: the same search, filters, tile and sort, no page. */
export const submissionsExportHref = (query: SubmissionsQuery): string => hrefWith(SUBMISSIONS_EXPORT_PATH, changedParams({ ...query, page: DEFAULT_QUERY.page }));

/** A header's link: the other direction when it already sorts, else its first direction; back to page 1. */
export function sortHref(query: SubmissionsQuery, column: SortColumn): string {
  const dir = query.sort === column ? (query.dir === "asc" ? "desc" : "asc") : FIRST_DIRECTION[column];
  return submissionsHref({ ...query, sort: column, dir, page: 1 });
}

/**
 * The review page's link from a row: it carries the list it came from (search, filters, tile, sort,
 * page) as one `from` parameter, so the review's Previous / Next and Close can follow that list
 * (read it back with lib/submissions/query.ts listQueryOf). The plain list adds nothing.
 */
export const LIST_FROM_PARAM = "from";
/** Where Close returns when it is not the Submissions list (a role board): an app path under /r/. */
export const LIST_BACK_PARAM = "back";

const fromOf = (query: SubmissionsQuery) => new URLSearchParams(changedParams(query).map(([key, value]) => [key, value])).toString();

/** `back` when Close should not return to the Submissions page (an assessment's tab). */
export function reviewLinkOf(reviewHref: string, query: SubmissionsQuery, back: string | null = null): string {
  const from = fromOf(query);
  const params: readonly (readonly [string, string])[] = [...(from === "" ? [] : [[LIST_FROM_PARAM, from] as const]), ...(back === null ? [] : [[LIST_BACK_PARAM, back] as const])];
  return params.length === 0 ? reviewHref : `${reviewHref}?${new URLSearchParams(params.map(([key, value]) => [key, value])).toString()}`;
}

/** From a role board: the list is that role's candidates (Submissions filtered to the role, in its default order), and Close goes back to the board. */
export function boardReviewLinkOf(reviewHref: string, roleId: string, boardPath: string): string {
  const params = new URLSearchParams([[LIST_FROM_PARAM, fromOf({ ...DEFAULT_QUERY, role: [roleId] })], [LIST_BACK_PARAM, boardPath]]);
  return `${reviewHref}?${params.toString()}`;
}

/** True when a search, a filter, a tile or a flag narrows the rows (sort and page do not). */
export const isFiltered = (query: SubmissionsQuery) =>
  query.q !== "" || FILTER_GROUPS.some((group) => query[group].length > 0) || query.date !== DEFAULT_QUERY.date || query.tile !== DEFAULT_QUERY.tile || query.flag !== DEFAULT_QUERY.flag;
