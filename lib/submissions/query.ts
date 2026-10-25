/** Reads the Submissions table's URL and applies its search, filters, sort and page to the rows. Pure. */
import { z } from "zod";
import { matchesStatusFilter } from "../admin/status-filter.ts";
import { CHALLENGE_ID_PATTERN } from "../challenges/schema.ts";
import { ROLE_ID_PATTERN } from "../roles/schema.ts";
import {
  DATE_RANGE_KEYS,
  DATE_RANGES,
  type DateRange,
  DECISION_FILTERS,
  type DecisionFilter,
  DEFAULT_QUERY,
  FLAGS,
  isStatusFilter,
  LIST_SEPARATOR,
  PAGE_SIZE,
  SORT_COLUMNS,
  SORT_DIRECTIONS,
  type SubmissionsQuery,
} from "./params.ts";
import { type FlagCounts, flagCounts, hasFlag } from "./flags.ts";
import { orderOf } from "./order.ts";
import type { SubmissionListRow } from "./row.ts";
import { type TileCounts, tileCounts, tileMatches, TILES } from "./tiles.ts";

const MAX_SEARCH_LENGTH = 200;
/** A team member id (lib/history/actor.ts). */
const MAX_REVIEWER_ID_LENGTH = 200;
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
const isRoleId = (value: string): value is string => ROLE_ID_PATTERN.test(value);
const isReviewerId = (value: string): value is string => value !== "" && value.length <= MAX_REVIEWER_ID_LENGTH;

/** Anything unreadable falls back to its default: a hand-edited URL never breaks the page. */
const submissionsQuerySchema = z.object({
  q: z.string().trim().max(MAX_SEARCH_LENGTH).catch(DEFAULT_QUERY.q),
  challenge: tickedList(isChallengeId),
  role: tickedList(isRoleId),
  status: tickedList(isStatusFilter),
  decision: tickedList(isDecisionFilter),
  reviewer: tickedList(isReviewerId),
  date: z.enum(DATE_RANGE_KEYS).catch(DEFAULT_QUERY.date),
  tile: z.enum(TILES).catch(DEFAULT_QUERY.tile),
  flag: z.enum(FLAGS).nullable().default(DEFAULT_QUERY.flag).catch(DEFAULT_QUERY.flag),
  sort: z.enum(SORT_COLUMNS).catch(DEFAULT_QUERY.sort),
  dir: z.enum(SORT_DIRECTIONS).catch(DEFAULT_QUERY.dir),
  page: z.coerce.number().int().min(1).catch(DEFAULT_QUERY.page),
});

type RawParams = Readonly<Record<string, string | readonly string[] | undefined>>;

/** Next.js searchParams to a query; a repeated parameter counts by its first value. */
export function parseSubmissionsQuery(params: RawParams): SubmissionsQuery {
  const first = Object.fromEntries(Object.entries(params).map(([key, value]) => [key, typeof value === "string" ? value : value?.[0]]));
  return submissionsQuerySchema.parse(first);
}

/** The list a review page was opened from: its `from` parameter (params.ts reviewLinkOf) back as a query; the plain list without one. */
export const listQueryOf = (from: string | undefined): SubmissionsQuery => (from === undefined ? DEFAULT_QUERY : parseSubmissionsQuery(Object.fromEntries(new URLSearchParams(from))));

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

/** Nobody reviewed it yet: only a filter without reviewers lets it through. */
const hasTickedReviewer = (row: SubmissionListRow, ticked: readonly string[]) => ticked.length === 0 || row.reviewers.some((reviewer) => ticked.includes(reviewer.id));

function matches(row: SubmissionListRow, query: SubmissionsQuery, now: Date): boolean {
  return (
    matchesSearch(row, query.q) &&
    isTicked(query.challenge, row.challengeId) &&
    (query.role.length === 0 || (row.roleId !== null && query.role.includes(row.roleId))) &&
    matchesStatusFilter(row.status, query.status) &&
    isTicked(query.decision, row.decision) &&
    hasTickedReviewer(row, query.reviewer) &&
    withinRange(row, query.date, now) &&
    tileMatches(row, query.tile) &&
    (query.flag === null || hasFlag(row, query.flag, now))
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
  /** Deadline < 24h and Stale > 5d, counted the same way. */
  readonly flags: FlagCounts;
}

/** Every row the search, the tick boxes, the date range, the tile and the flag let through, in the chosen order: the table's pages, the CSV export and the review page's Previous / Next. */
export function matchingSubmissions(rows: readonly SubmissionListRow[], query: SubmissionsQuery, now: Date): readonly SubmissionListRow[] {
  return rows.filter((row) => matches(row, query, now)).toSorted(orderOf(query.sort, query.dir));
}

/** Filters and sorts (matchingSubmissions) and cuts out one page of PAGE_SIZE rows. */
export function querySubmissions(rows: readonly SubmissionListRow[], query: SubmissionsQuery, now: Date): SubmissionsPage {
  const matching = matchingSubmissions(rows, query, now);
  const pageCount = Math.max(1, Math.ceil(matching.length / PAGE_SIZE));
  const page = Math.min(query.page, pageCount);
  const start = (page - 1) * PAGE_SIZE;
  const shown = matching.slice(start, start + PAGE_SIZE);
  const counted = rows.filter((row) => matchesStatusFilter(row.status, []));
  return { rows: shown, total: matching.length, page, pageCount, from: shown.length === 0 ? 0 : start + 1, to: start + shown.length, counts: tileCounts(counted), flags: flagCounts(counted, now) };
}
