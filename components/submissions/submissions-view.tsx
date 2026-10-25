import type { ChallengeChoice } from "../../lib/challenges/schema.ts";
import { isFiltered, SUBMISSIONS_PATH, type SubmissionsQuery, submissionsExportHref } from "../../lib/submissions/params.ts";
import type { SubmissionsPage } from "../../lib/submissions/query.ts";
import { PageTop } from "../admin/page-top.tsx";
import { ButtonLink } from "../admin/ui/button.tsx";
import { EmptyState } from "../admin/ui/empty-state.tsx";
import { PageActions } from "./page-actions.tsx";
import { Pagination } from "./pagination.tsx";
import { StatusTiles } from "./status-tiles.tsx";
import { SubmissionsTable } from "./submissions-table.tsx";
import { type FilterChoices, SubmissionsToolbar } from "./submissions-toolbar.tsx";
import { SUBMISSIONS_TEXT as TEXT } from "./texts.ts";

interface SubmissionsViewProps {
  readonly query: SubmissionsQuery;
  readonly result: SubmissionsPage;
  /** The Filter popover's challenges, roles and reviewers. */
  readonly choices: FilterChoices;
  /** What Invite offers, the default first. */
  readonly inviteChallenges: readonly ChallengeChoice[];
  readonly isMailReady: boolean;
}

function Empty({ query }: { readonly query: SubmissionsQuery }) {
  if (isFiltered(query)) {
    const clear = <ButtonLink href={SUBMISSIONS_PATH}>{TEXT.clearFilters}</ButtonLink>;
    return <EmptyState title={TEXT.noMatchTitle} text={TEXT.noMatchText} action={clear} />;
  }
  return <EmptyState title={TEXT.emptyTitle} text={TEXT.emptyText} />;
}

/** The Submissions page as one column: the topbar with Invite and "…", the toolbar, the status tiles, the table edge to edge (or why it is empty), and the footer. */
export function SubmissionsView({ query, result, choices, inviteChallenges, isMailReady }: SubmissionsViewProps) {
  const actions = <PageActions challenges={inviteChallenges} isMailReady={isMailReady} exportHref={submissionsExportHref(query)} />;
  return (
    <div className="submissions-page">
      <PageTop current={TEXT.title} actions={actions} />
      <SubmissionsToolbar query={query} choices={choices} />
      <StatusTiles query={query} counts={result.counts} flags={result.flags} />
      <div className="submissions-body">
        {result.total === 0 ? (
          <div className="submissions-empty">
            <Empty query={query} />
          </div>
        ) : (
          <SubmissionsTable rows={result.rows} query={query} />
        )}
      </div>
      {result.total === 0 ? null : <Pagination query={query} result={result} />}
    </div>
  );
}
