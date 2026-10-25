/** Reads the Submissions table's URL and applies its search, filters, sort and page to the rows. Pure. */
import { z } from "zod";
import { CHALLENGE_ID_PATTERN } from "../challenges/schema.ts";
import {
  DATE_RANGE_KEYS,
  DATE_RANGES,
  type DateRange,
  DECISION_FILTERS,
  type DecisionFilter,
  DEFAULT_QUERY,
  isStatusFilter,
  LIST_SEPARATOR,
  PAGE_SIZE,
  SORT_ORDERS,
  type SortOrder,
  type SubmissionsQuery,
} from "./params.ts";
import type { SubmissionListRow } from "./row.ts";
import { type TileCounts, tileCounts, tileMatches, TILES } from "./tiles.ts";

const MAX_SEARCH_LENGTH = 200;
const DAY_MS = 86_400_000;

/** "a,b,a,zzz" to the known values in it, each once; anything else to none. */
function tickedList<T extends string>(isKnown: (value: string) => value is T) {
  return z
    .string()
    .transform((raw) => [...new Set(raw.split(LIST_SEPARATOR).map((value) => value.trim()))].filter(isKnown))
    .catch([]);
}

const isDecisionFilter = (value: string): value is DecisionFilter => (DECISION_FILTERS as readonly string[]).includes(value);
const isChallengeId = (value: string): value is string => CHALLENGE_ID_PATTERN.test(value);

/** Anything unreadable falls back to its default: a hand-edited URL never breaks the page. */
const submissionsQuerySchema = z.object({
  q: z.string().trim().max(MAX_SEARCH_LENGTH).catch(DEFAULT_QUERY.q),
  status: tickedList(isStatusFilter),
  decision: tickedList(isDecisionFilter),
  challenge: tickedList(isChallengeId),
  date: z.enum(DATE_RANGE_KEYS).catch(DEFAULT_QUERY.date),
  tile: z.enum(TILES).catch(DEFAULT_QUERY.tile),
  sort: z.enum(SORT_ORDERS).catch(DEFAULT_QUERY.sort),
  page: z.coerce.number().int().min(1).catch(DEFAULT_QUERY.page),
});

type RawParams = Readonly<Record<string, string | readonly string[] | undefined>>;

/** Next.js searchParams to a query; a repeated parameter counts by its first value. */
export function parseSubmissionsQuery(params: RawParams): SubmissionsQuery {
  const first = Object.fromEntries(Object.entries(params).map(([key, value]) => [key, typeof value === "string" ? value : value?.[0]]));
  return submissionsQuerySchema.parse(first);
}

function matchesSearch(row: SubmissionListRow, q: string): boolean {
  const needle = q.toLowerCase();
  return needle === "" || row.name.toLowerCase().includes(needle) || row.email.toLowerCase().includes(needle);
}

function withinRange(row: SubmissionListRow, range: DateRange, now: Date): boolean {
  const days = DATE_RANGES[range];
  return days === null || Date.parse(row.activityAt) >= now.getTime() - days * DAY_MS;
}

/** Nothing ticked lets every value through. */
const isTicked = <T extends string>(ticked: readonly T[], value: T) => ticked.length === 0 || ticked.includes(value);

/** A withdrawn row shows only while Withdrawn is ticked; the other fine states match their tick, or anything when none is ticked. */
export function matchesStatusFilter(row: SubmissionListRow, ticked: readonly string[]): boolean {
  if (row.status.key === "withdrawn") return ticked.includes("withdrawn");
  return isTicked(ticked, row.status.key);
}

function matches(row: SubmissionListRow, query: SubmissionsQuery, now: Date): boolean {
  return (
    matchesSearch(row, query.q) &&
    matchesStatusFilter(row, query.status) &&
    isTicked(query.decision, row.decision) &&
    isTicked(query.challenge, row.challengeId) &&
    withinRange(row, query.date, now) &&
    tileMatches(row, query.tile)
  );
}

export interface SubmissionsPage {
  readonly rows: readonly SubmissionListRow[];
  /** Rows matching the search and filters, over every page. */
  readonly total: number;
  /** The page shown: the one asked for, or the last one when that is past the end. */
  readonly page: number;
  readonly pageCount: number;
  /** 1-based positions of the first and last row shown; both 0 when nothing matches. */
  readonly from: number;
  readonly to: number;
  /** What each status tile would show, counted over the whole list before any search, filter or tile (the hidden withdrawn left out). */
  readonly counts: TileCounts;
}

const byActivity = (order: SortOrder) => (a: SubmissionListRow, b: SubmissionListRow) => {
  const newestFirst = Date.parse(b.activityAt) - Date.parse(a.activityAt);
  return order === "newest" ? newestFirst : -newestFirst;
};

/** Filters (search, tick boxes, date range, tile), sorts by date and cuts out one page of PAGE_SIZE rows. */
export function querySubmissions(rows: readonly SubmissionListRow[], query: SubmissionsQuery, now: Date): SubmissionsPage {
  const matching = rows.filter((row) => matches(row, query, now)).toSorted(byActivity(query.sort));
  const pageCount = Math.max(1, Math.ceil(matching.length / PAGE_SIZE));
  const page = Math.min(query.page, pageCount);
  const start = (page - 1) * PAGE_SIZE;
  const shown = matching.slice(start, start + PAGE_SIZE);
  const counted = rows.filter((row) => matchesStatusFilter(row, []));
  return { rows: shown, total: matching.length, page, pageCount, from: shown.length === 0 ? 0 : start + 1, to: start + shown.length, counts: tileCounts(counted) };
}
