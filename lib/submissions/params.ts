/**
 * The Submissions table's URL: which search, filters, sort and page it shows. Pure and light (no zod,
 * no challenge files), so the browser's filter bar builds the same links as the server.
 */
import type { BoardStatus } from "../admin/status.ts";
import { VERDICT_KEYS } from "../admin/verdict-summary.ts";

export const SUBMISSIONS_PATH = "/r/submissions";
export const PAGE_SIZE = 50;
/** Ticked filter values travel as one comma separated parameter: ?status=submitted,transcribed */
export const LIST_SEPARATOR = ",";

/** Every board status except Invited: a candidate who has not started and still can is not a submission. */
export const LIST_STATUSES = ["in_progress", "video_missing", "submitted", "transcribed", "expired"] as const satisfies readonly BoardStatus[];
export type ListStatus = (typeof LIST_STATUSES)[number];

/** The verdict summary of a row (all Yes, all No, split), or none yet. */
export const NO_VERDICT = "none";
export const VERDICT_FILTERS = [VERDICT_KEYS.yes, VERDICT_KEYS.no, VERDICT_KEYS.split, NO_VERDICT] as const;
export type VerdictFilter = (typeof VERDICT_FILTERS)[number];

/** "Any time" or the last N days, counted back from now. */
export const DATE_RANGES = { any: null, "7d": 7, "30d": 30, "90d": 90 } as const satisfies Readonly<Record<string, number | null>>;
export type DateRange = keyof typeof DATE_RANGES;
export const DATE_RANGE_KEYS = Object.keys(DATE_RANGES) as [DateRange, ...DateRange[]];

export const SORT_ORDERS = ["newest", "oldest"] as const;
export type SortOrder = (typeof SORT_ORDERS)[number];

/** The filters with tick boxes; nothing ticked in a group means the whole group. */
export const FILTER_GROUPS = ["status", "verdict", "challenge"] as const;
export type FilterGroupId = (typeof FILTER_GROUPS)[number];

export interface SubmissionsQuery {
  /** Part of a name or email. */
  readonly q: string;
  readonly status: readonly ListStatus[];
  readonly verdict: readonly VerdictFilter[];
  /** Challenge ids. */
  readonly challenge: readonly string[];
  readonly date: DateRange;
  readonly sort: SortOrder;
  /** 1-based. */
  readonly page: number;
}

export const DEFAULT_QUERY: SubmissionsQuery = { q: "", status: [], verdict: [], challenge: [], date: "any", sort: "newest", page: 1 };

/** The query's URL parameters, leaving out every default, so the plain list stays /r/submissions. */
function changedParams(query: SubmissionsQuery): readonly (readonly [string, string])[] {
  const lists = FILTER_GROUPS.filter((group) => query[group].length > 0).map((group) => [group, query[group].join(LIST_SEPARATOR)] as const);
  const singles = (["date", "sort", "page"] as const).filter((key) => query[key] !== DEFAULT_QUERY[key]).map((key) => [key, String(query[key])] as const);
  return [...(query.q === "" ? [] : [["q", query.q] as const]), ...lists, ...singles];
}

export function submissionsHref(query: SubmissionsQuery): string {
  const search = new URLSearchParams(changedParams(query).map(([key, value]) => [key, value])).toString();
  return search === "" ? SUBMISSIONS_PATH : `${SUBMISSIONS_PATH}?${search}`;
}

/** True when a search or a filter narrows the rows (sort and page do not). */
export const isFiltered = (query: SubmissionsQuery) =>
  query.q !== "" || FILTER_GROUPS.some((group) => query[group].length > 0) || query.date !== DEFAULT_QUERY.date;
