/**
 * Where a Submissions list lives: the Submissions page, or an assessment's Submissions tab, which is the same list
 * scoped to that assessment. Every link of the list (search, Filter, tiles, sorting, pages, a row's
 * review, Export CSV) goes through here, so the tab's links stay on the tab. Pure.
 */
import { changedParams, DEFAULT_QUERY, FIRST_DIRECTION, hrefWith, reviewLinkOf, type SortColumn, SUBMISSIONS_PATH, type SubmissionsQuery, submissionsExportHref } from "./params.ts";

export interface ListLocation {
  readonly path: string;
  /** Parameters every link keeps (the tab's `tab=submissions`). */
  readonly fixed: readonly (readonly [string, string])[];
  /** The assessment the list is scoped to; null on the Submissions page. */
  readonly challengeId: string | null;
}

export const SUBMISSIONS_LOCATION: ListLocation = { path: SUBMISSIONS_PATH, fixed: [], challengeId: null };

export const assessmentLocation = (assessmentPath: string, challengeId: string): ListLocation => ({ path: assessmentPath, fixed: [["tab", "submissions"]], challengeId });

/** The query with the location's scope: what the export and a review's Previous / Next read. */
const scopedQuery = (location: ListLocation, query: SubmissionsQuery): SubmissionsQuery => (location.challengeId === null ? query : { ...query, challenge: [location.challengeId] });

export const listHref = (location: ListLocation, query: SubmissionsQuery): string => hrefWith(location.path, [...location.fixed, ...changedParams(query)]);

/** A header's link: the other direction when it already sorts, else its first direction; back to page 1. */
export function listSortHref(location: ListLocation, query: SubmissionsQuery, column: SortColumn): string {
  const dir = query.sort === column ? (query.dir === "asc" ? "desc" : "asc") : FIRST_DIRECTION[column];
  return listHref(location, { ...query, sort: column, dir, page: 1 });
}

/** Every row the list shows, all pages, as CSV. */
export const listExportHref = (location: ListLocation, query: SubmissionsQuery): string => submissionsExportHref(scopedQuery(location, query));

/** A row's review: it carries the (scoped) list, and on a tab Close returns to the tab. */
export const listReviewLink = (location: ListLocation, reviewHref: string, query: SubmissionsQuery): string =>
  location.challengeId === null ? reviewLinkOf(reviewHref, query) : reviewLinkOf(reviewHref, scopedQuery(location, query), listHref(location, query));

/** The list without search, filters, tile or sort: what "Clear filters" opens. */
export const clearedHref = (location: ListLocation): string => listHref(location, DEFAULT_QUERY);
