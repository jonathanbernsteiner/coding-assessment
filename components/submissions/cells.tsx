import Link from "next/link";
import { formatShortDateTime, formatTimeUsed } from "../../lib/submissions/format.ts";
import type { SubmissionListRow } from "../../lib/submissions/row.ts";
import { classNames } from "../admin/ui/class-names.ts";
import { SUBMISSIONS_TEXT as TEXT } from "./texts.ts";

const DASH = "—";

/** Name on top, email below; the name links to the review when there is one. */
export function CandidateCell({ row }: { readonly row: SubmissionListRow }) {
  return (
    <td>
      <div className="submissions-stack">
        {row.reviewHref === null ? (
          <span className="submissions-name">{row.name}</span>
        ) : (
          <Link className="submissions-name" href={row.reviewHref} aria-label={TEXT.openReview(row.name)}>
            {row.name}
          </Link>
        )}
        <span className="submissions-sub">{row.email}</span>
      </div>
    </td>
  );
}

/** "Oct 23, 9:33 AM PDT"; a dash before the submit. */
export function SubmittedCell({ at }: { readonly at: string | null }) {
  if (at === null) {
    return (
      <td className="submissions-sub" title={TEXT.notSubmitted}>
        {DASH}
      </td>
    );
  }
  return (
    <td className="submissions-sub">
      <time className="submissions-number" dateTime={at}>
        {formatShortDateTime(at)}
      </time>
    </td>
  );
}

/** "28m 40s of 30 min"; a dash while the clock never ran. */
export function TimeUsedCell({ row, className }: { readonly row: SubmissionListRow; readonly className?: string }) {
  const time = formatTimeUsed(row.timeUsedMs, row.timeLimitMs);
  if (time.used === null) return <td className={classNames("submissions-sub", className)}>{DASH}</td>;
  return (
    <td className={className}>
      <span className="submissions-number">{time.used}</span> <span className="submissions-sub">{TEXT.timeOf(time.limit)}</span>
    </td>
  );
}
