import Link from "next/link";
import { type ListLocation, listReviewLink, listSortHref } from "../../lib/submissions/location.ts";
import type { SortColumn, SubmissionsQuery } from "../../lib/submissions/params.ts";
import type { SubmissionListRow } from "../../lib/submissions/row.ts";
import { classNames } from "../admin/ui/class-names.ts";
import { SortDownIcon, SortIcon, SortUpIcon } from "../admin/ui/icons.tsx";
import { TableWrap } from "../admin/ui/table-wrap.tsx";
import { MID_HIDDEN, OPTIONAL, ROLE_COLUMN, WIDE_ONLY } from "./columns.ts";
import { SubmissionRow } from "./submission-row.tsx";
import { SUBMISSIONS_TEXT as TEXT } from "./texts.ts";

interface SortHeaderProps {
  readonly location: ListLocation;
  readonly query: SubmissionsQuery;
  readonly column: SortColumn;
  readonly label: string;
  readonly className?: string;
}

/** The blue up or down arrow on the active one, the grey arrow-up-down on the others; a click turns it the other way. */
function SortHeader({ location, query, column, label, className }: SortHeaderProps) {
  const isActive = query.sort === column;
  const ariaSort = isActive ? (query.dir === "asc" ? "ascending" : "descending") : undefined;
  return (
    <th scope="col" className={className} aria-sort={ariaSort}>
      <Link className={classNames("submissions-sort", isActive && "is-active")} href={listSortHref(location, query, column)} scroll={false} title={TEXT.sortBy(label)}>
        {label}
        {!isActive ? <SortIcon /> : query.dir === "asc" ? <SortUpIcon /> : <SortDownIcon />}
      </Link>
    </th>
  );
}

interface SubmissionsTableProps {
  readonly rows: readonly SubmissionListRow[];
  /** Where the list lives (the Submissions page or an assessment's tab): the headers sort there and the rows carry it to the review. */
  readonly location: ListLocation;
  readonly query: SubmissionsQuery;
  /** False on a challenge's tab, where every row has the same assessment. */
  readonly showAssessment?: boolean;
  /** The table's name for screen readers. */
  readonly label?: string;
}

/**
 * One row per candidate: who, which assessment, where it stands, the submit day, the
 * team's decision, and who reviewed. The Submissions page and a challenge's Submissions tab show this same table.
 */
export function SubmissionsTable({ rows, location, query, showAssessment = true, label = TEXT.title }: SubmissionsTableProps) {
  const hrefOf = (row: SubmissionListRow) => (row.reviewHref === null ? null : listReviewLink(location, row.reviewHref, query));
  return (
    <TableWrap className="submissions-table-wrap">
      <table className="ui-table submissions-table" aria-label={label}>
        <thead>
          <tr>
            <SortHeader location={location} query={query} column="candidate" label={TEXT.columns.candidate} />
            {showAssessment ? (
              <th scope="col" className={`${OPTIONAL} ${MID_HIDDEN}`}>
                {TEXT.columns.challenge}
              </th>
            ) : null}
            {showAssessment ? <SortHeader location={location} query={query} column="role" label={TEXT.columns.role} className={`${OPTIONAL} ${WIDE_ONLY} ${ROLE_COLUMN}`} /> : null}
            <SortHeader location={location} query={query} column="status" label={TEXT.columns.status} className={OPTIONAL} />
            <SortHeader location={location} query={query} column="submitted" label={TEXT.columns.submitted} className={`${OPTIONAL} ${MID_HIDDEN}`} />
            <SortHeader location={location} query={query} column="decision" label={TEXT.columns.decision} />
            <th scope="col" className={`${OPTIONAL} ${WIDE_ONLY} ${MID_HIDDEN}`}>
              {TEXT.columns.reviewers}
            </th>
            <th scope="col" className="submissions-menu-cell" aria-label={TEXT.columns.actions} />
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <SubmissionRow key={row.reviewId} row={row} href={hrefOf(row)} showAssessment={showAssessment} />
          ))}
        </tbody>
      </table>
    </TableWrap>
  );
}
