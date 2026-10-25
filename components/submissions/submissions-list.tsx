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
  /** What the list says before anyone is invited. */
  readonly emptyText?: string;
  readonly label?: string;
}

export function SubmissionsList({ location, query, result, choices, showAssessment = true, end, emptyText = TEXT.emptyText, label }: SubmissionsListProps) {
  const empty = isFiltered(query) ? (
    <EmptyState title={TEXT.noMatchTitle} text={TEXT.noMatchText} action={<ButtonLink href={clearedHref(location)}>{TEXT.clearFilters}</ButtonLink>} />
  ) : (
    <EmptyState title={TEXT.emptyTitle} text={emptyText} />
  );
  return (
    <>
      <SubmissionsToolbar location={location} query={query} choices={choices} end={end} />
      <StatusTiles location={location} query={query} counts={result.counts} flags={result.flags} />
      <div className="submissions-body">
        {result.total === 0 ? <div className="submissions-empty">{empty}</div> : <SubmissionsTable rows={result.rows} location={location} query={query} showAssessment={showAssessment} label={label} />}
      </div>
      {result.total === 0 ? null : <Pagination location={location} query={query} result={result} />}
    </>
  );
}
