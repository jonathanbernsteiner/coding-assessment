import Link from "next/link";
import type { RecentSubmission } from "../../../lib/admin/dashboard.ts";
import { ArrowRightIcon } from "../board/board-icons.tsx";
import { DASHBOARD_TEXT } from "../texts.ts";
import { Card } from "../ui/card.tsx";
import { Chip } from "../ui/chip.tsx";
import { chipToneOf } from "../ui/chip-tones.ts";

function SubmissionRow({ row }: { readonly row: RecentSubmission }) {
  const chip = row.verdict ?? row.status;
  return (
    <li>
      <Link className="dash-submission" href={row.href}>
        <span className="dash-submission-main">
          <span className="dash-submission-name">{row.name}</span>
          <span className="dash-muted">{row.assessment}</span>
        </span>
        <span className="dash-submission-side">
          <span className="dash-muted dash-submission-when">{row.submittedAt}</span>
          <Chip tone={chipToneOf(chip.tone)}>{chip.label}</Chip>
        </span>
      </Link>
    </li>
  );
}

interface RecentSubmissionsProps {
  readonly rows: readonly RecentSubmission[];
  /** Submitted and without a verdict, over every role. */
  readonly pending: number;
  readonly submissionsHref: string;
}

/** The newest submissions with their verdict (or status while there is none), and the way to all of them. */
export function RecentSubmissions({ rows, pending, submissionsHref }: RecentSubmissionsProps) {
  const pill = (
    <Chip className="dash-count-pill" title={DASHBOARD_TEXT.pendingHint}>
      {DASHBOARD_TEXT.pendingLower(pending)}
    </Chip>
  );
  const arrow = (
    <Link className="ui-menu-trigger" href={submissionsHref} aria-label={DASHBOARD_TEXT.allSubmissions}>
      <ArrowRightIcon />
    </Link>
  );
  return (
    <Card title={DASHBOARD_TEXT.recent} badge={pill} label={DASHBOARD_TEXT.recent} actions={arrow} className="dash-card">
      {rows.length === 0 ? (
        <p className="dash-muted">{DASHBOARD_TEXT.noSubmissions}</p>
      ) : (
        <>
          <ul className="dash-submissions">
            {rows.map((row) => (
              <SubmissionRow key={row.reviewId} row={row} />
            ))}
          </ul>
          <Link className="dash-view-all" href={submissionsHref}>{DASHBOARD_TEXT.viewAll}</Link>
        </>
      )}
    </Card>
  );
}
