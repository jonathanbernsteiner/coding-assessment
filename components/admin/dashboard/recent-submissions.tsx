import Link from "next/link";
import type { RecentSubmission } from "../../../lib/admin/dashboard.ts";
import { submissionsHref, DEFAULT_QUERY } from "../../../lib/submissions/params.ts";
import { TILE_STATUSES } from "../../../lib/submissions/tiles.ts";
import { DecisionChip } from "../../decisions/decision-chip.tsx";
import { ArrowRightIcon, InboxIcon } from "../board/board-icons.tsx";
import { CountPill, SectionLabel } from "../page-top.tsx";
import { DASHBOARD_TEXT } from "../texts.ts";
import { StatusChipView } from "../ui/status-chip.tsx";

function SubmissionRow({ row }: { readonly row: RecentSubmission }) {
  return (
    <li className="dash-submission-item">
      <Link className="dash-submission" href={row.href}>
        <span className="dash-submission-main">
          <span className="dash-submission-name">{row.name}</span>
          <span className="dash-muted">{row.assessment}</span>
        </span>
        <span className="dash-submission-side">
          <span className="dash-muted dash-submission-when">{row.submittedAt}</span>
          <StatusChipView view={row.status} />
          {row.status.list === "reviewed" ? <DecisionChip decision={row.decision} /> : null}
        </span>
      </Link>
    </li>
  );
}

interface RecentSubmissionsProps {
  readonly rows: readonly RecentSubmission[];
  /** Every submission still Review pending. */
  readonly reviewPending: number;
}

/** The RECENT SUBMISSIONS section: the newest first with their status (and the decision once Reviewed); the pill opens the ones that wait for a review. */
export function RecentSubmissions({ rows, reviewPending }: RecentSubmissionsProps) {
  const pendingHref = submissionsHref({ ...DEFAULT_QUERY, status: TILE_STATUSES.review_pending });
  const pill = (
    <Link className="dash-pill-link" href={pendingHref} title={DASHBOARD_TEXT.reviewPendingHint}>
      <CountPill>{DASHBOARD_TEXT.reviewPending(reviewPending)}</CountPill>
    </Link>
  );
  const arrow = (
    <Link className="dx-link" href={submissionsHref(DEFAULT_QUERY)}>
      {DASHBOARD_TEXT.viewAll}
      <ArrowRightIcon />
    </Link>
  );
  return (
    <section className="dash-section" aria-label={DASHBOARD_TEXT.recent}>
      <SectionLabel label={DASHBOARD_TEXT.recent} badge={pill} action={arrow} />
      {rows.length === 0 ? (
        <p className="dx-empty">
          <InboxIcon />
          {DASHBOARD_TEXT.noSubmissions}
        </p>
      ) : (
        <ul className="dash-rows">
          {rows.map((row) => (
            <SubmissionRow key={row.reviewId} row={row} />
          ))}
        </ul>
      )}
    </section>
  );
}
