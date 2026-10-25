import type { ChallengeChoice } from "../../lib/challenges/schema.ts";
import { rowsWithListContext } from "../../lib/review/list-context.ts";
import { isFiltered, SUBMISSIONS_PATH, type SubmissionsQuery } from "../../lib/submissions/params.ts";
import type { SubmissionsPage } from "../../lib/submissions/query.ts";
import { ButtonLink } from "../admin/ui/button.tsx";
import { EmptyState } from "../admin/ui/empty-state.tsx";
import { PageHeader } from "../admin/ui/page-header.tsx";
import { Pagination } from "./pagination.tsx";
import { StatusTiles } from "./status-tiles.tsx";
import { SubmissionsTable } from "./submissions-table.tsx";
import { SubmissionsToolbar } from "./submissions-toolbar.tsx";
import { SUBMISSIONS_TEXT as TEXT } from "./texts.ts";

interface SubmissionsViewProps {
  readonly query: SubmissionsQuery;
  readonly result: SubmissionsPage;
  readonly challenges: readonly ChallengeChoice[];
  /** Where candidates are invited: the roles list (each role's board has Invite). */
  readonly invitesHref: string;
}

function Empty({ query, invitesHref }: Pick<SubmissionsViewProps, "query" | "invitesHref">) {
  if (isFiltered(query)) {
    const clear = <ButtonLink href={SUBMISSIONS_PATH}>{TEXT.clearFilters}</ButtonLink>;
    return <EmptyState title={TEXT.noMatchTitle} text={TEXT.noMatchText} action={clear} />;
  }
  return <EmptyState title={TEXT.emptyTitle} text={TEXT.emptyText} action={<ButtonLink href={invitesHref}>{TEXT.inviteCandidates}</ButtonLink>} />;
}

/** The Submissions page as one column: topbar, toolbar, the status tiles, the table edge to edge (or why it is empty), and the footer. */
export function SubmissionsView({ query, result, challenges, invitesHref }: SubmissionsViewProps) {
  return (
    <div className="submissions-page">
      <PageHeader title={TEXT.title} />
      <SubmissionsToolbar query={query} challenges={challenges} />
      <StatusTiles query={query} counts={result.counts} />
      <div className="submissions-body">
        {result.total === 0 ? (
          <div className="submissions-empty">
            <Empty query={query} invitesHref={invitesHref} />
          </div>
        ) : (
          <SubmissionsTable rows={rowsWithListContext(result.rows, query)} />
        )}
      </div>
      {result.total === 0 ? null : <Pagination query={query} result={result} />}
    </div>
  );
}
