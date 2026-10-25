import Link from "next/link";
import type { RecentSubmission } from "../../../lib/admin/dashboard.ts";
import { ArrowRightIcon, InboxIcon } from "../board/board-icons.tsx";
import { CountPill, SectionLabel } from "../page-top.tsx";
import { DASHBOARD_TEXT } from "../texts.ts";
import { Chip } from "../ui/chip.tsx";
import { chipToneOf } from "../ui/chip-tones.ts";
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
          {row.verdict === null ? null : <Chip tone={chipToneOf(row.verdict.tone)}>{row.verdict.label}</Chip>}
        </span>
      </Link>
    </li>
  );
}

interface RecentSubmissionsProps {
  readonly rows: readonly RecentSubmission[];
  /** Completed and not controlled yet, over every role. */
  readonly pending: number;
  readonly submissionsHref: string;
}

/** The RECENT SUBMISSIONS section: the newest first with their status and verdict, and the way to all of them. */
export function RecentSubmissions({ rows, pending, submissionsHref }: RecentSubmissionsProps) {
  const pill = <CountPill title={DASHBOARD_TEXT.pendingHint}>{DASHBOARD_TEXT.pendingLower(pending)}</CountPill>;
  const arrow = (
    <Link className="dx-icon-button" href={submissionsHref} aria-label={DASHBOARD_TEXT.allSubmissions}>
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
