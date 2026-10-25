/**
 * The Submissions table's URL: which search, filters, sort and page it shows. Pure and light (no zod,
 * no challenge files), so the browser's filter bar builds the same links as the server.
 */
import type { BoardStatus } from "../admin/status.ts";
import { DECISIONS, type DecisionKey } from "../decisions/schema.ts";
import { DEFAULT_TILE, type Tile } from "./tiles.ts";

export const SUBMISSIONS_PATH = "/r/submissions";
export const PAGE_SIZE = 50;
/** Ticked filter values travel as one comma separated parameter: ?status=submitted,transcribed */
export const LIST_SEPARATOR = ",";

/**
 * The fine states the Filter popover offers under Status; the chips themselves say Invited, Completed or
 * Controlled (lib/admin/list-status.ts). Withdrawn candidates stay hidden until that one is ticked.
 */
export const STATUS_FILTERS = ["in_progress", "video_missing", "expired", "withdrawn"] as const satisfies readonly BoardStatus[];
export type StatusFilter = (typeof STATUS_FILTERS)[number];
export const isStatusFilter = (value: string): value is StatusFilter => (STATUS_FILTERS as readonly string[]).includes(value);

/** The team's decision on a row: Pending (nothing set yet), Advance or Reject. */
export const DECISION_FILTERS = DECISIONS;
export type DecisionFilter = DecisionKey;

/** "Any time" or the last N days, counted back from now. */
export const DATE_RANGES = { any: null, "7d": 7, "30d": 30, "90d": 90 } as const satisfies Readonly<Record<string, number | null>>;
export type DateRange = keyof typeof DATE_RANGES;
export const DATE_RANGE_KEYS = Object.keys(DATE_RANGES) as [DateRange, ...DateRange[]];

export const SORT_ORDERS = ["newest", "oldest"] as const;
export type SortOrder = (typeof SORT_ORDERS)[number];

/** The filters with tick boxes; nothing ticked in a group means the whole group. */
export const FILTER_GROUPS = ["status", "decision", "challenge"] as const;
export type FilterGroupId = (typeof FILTER_GROUPS)[number];

export interface SubmissionsQuery {
  /** Part of a name or email. */
  readonly q: string;
  readonly status: readonly StatusFilter[];
  readonly decision: readonly DecisionFilter[];
  /** Challenge ids. */
  readonly challenge: readonly string[];
  readonly date: DateRange;
  /** The status tile above the table (tiles.ts); "all" means none. */
  readonly tile: Tile;
  readonly sort: SortOrder;
  /** 1-based. */
  readonly page: number;
}

export const DEFAULT_QUERY: SubmissionsQuery = { q: "", status: [], decision: [], challenge: [], date: "any", tile: DEFAULT_TILE, sort: "newest", page: 1 };

/** The query's URL parameters, leaving out every default, so the plain list stays /r/submissions. */
function changedParams(query: SubmissionsQuery): readonly (readonly [string, string])[] {
  const lists = FILTER_GROUPS.filter((group) => query[group].length > 0).map((group) => [group, query[group].join(LIST_SEPARATOR)] as const);
  const singles = (["date", "tile", "sort", "page"] as const).filter((key) => query[key] !== DEFAULT_QUERY[key]).map((key) => [key, String(query[key])] as const);
  return [...(query.q === "" ? [] : [["q", query.q] as const]), ...lists, ...singles];
}

export function submissionsHref(query: SubmissionsQuery): string {
  const search = new URLSearchParams(changedParams(query).map(([key, value]) => [key, value])).toString();
  return search === "" ? SUBMISSIONS_PATH : `${SUBMISSIONS_PATH}?${search}`;
}

/** True when a search, a filter or a tile narrows the rows (sort and page do not). */
export const isFiltered = (query: SubmissionsQuery) =>
  query.q !== "" || FILTER_GROUPS.some((group) => query[group].length > 0) || query.date !== DEFAULT_QUERY.date || query.tile !== DEFAULT_QUERY.tile;
