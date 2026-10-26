import type { ReactNode } from "react";
import { clearedHref, type ListLocation } from "../../lib/submissions/location.ts";
import { isFiltered, type SubmissionsQuery } from "../../lib/submissions/params.ts";
import type { SubmissionsPage } from "../../lib/submissions/query.ts";
import { ButtonLink } from "../admin/ui/button.tsx";
import { EmptyState } from "../admin/ui/empty-state.tsx";
import { Pagination } from "./pagination.tsx";
import { StatusTiles } from "./status-tiles.tsx";
import { SubmissionsTable } from "./submissions-table.tsx";
import { type FilterChoices, SubmissionsToolbar } from "./submissions-toolbar.tsx";
import { SUBMISSIONS_TEXT as TEXT } from "./texts.ts";

interface SubmissionsListProps {
  readonly location: ListLocation;
  readonly query: SubmissionsQuery;
  readonly result: SubmissionsPage;
  /** The Filter's fields: an assessment's tab leaves out Assessment and Role. */
  readonly choices: FilterChoices;
  /** False on an assessment's tab, where every row has the same assessment. */
  readonly showAssessment?: boolean;
  /** Labelled buttons at the toolbar's right end. */
  readonly end?: ReactNode;
  readonly label?: string;
}

/**
 * The Submissions list, the same on the Submissions page and on an assessment's Submissions tab: the
 * toolbar (search, Filter, the actions at the right), the status tiles, the table edge to edge (or why it is empty) and
 * the pages. Its links stay where it lives.
 */
export function SubmissionsList({ location, query, result, choices, showAssessment = true, end, label }: SubmissionsListProps) {
  const empty = isFiltered(query) ? (
    <EmptyState title={TEXT.noMatchTitle} action={<ButtonLink href={clearedHref(location)}>{TEXT.clearFilters}</ButtonLink>} />
  ) : (
    <EmptyState title={TEXT.emptyTitle} />
  );
  return (
    <>
      <SubmissionsToolbar location={location} query={query} choices={choices} end={end} />
      <StatusTiles location={location} query={query} counts={result.counts} />
      <div className="submissions-body">
        {result.total === 0 ? <div className="submissions-empty">{empty}</div> : <SubmissionsTable rows={result.rows} location={location} query={query} showAssessment={showAssessment} label={label} />}
      </div>
      {result.total === 0 ? null : <Pagination location={location} query={query} result={result} />}
    </>
  );
}
