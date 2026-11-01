import Link from "next/link";
import type { SubmissionListRow } from "../../lib/submissions/row.ts";
import { StatusChipView } from "../admin/ui/status-chip.tsx";
import { SUBMISSIONS_TEXT as TEXT } from "./texts.ts";

interface CandidateCellProps {
  readonly row: SubmissionListRow;
  /** The review, with the list it came from; null before there is anything to review. */
  readonly href: string | null;
  /** What the name does without a review: Candidate details. */
  readonly onOpenDetails: () => void;
}

/** Name on top, email below; the name links to the review when there is one, else opens Candidate details (for the keyboard; a click anywhere on the row does the same). */
export function CandidateCell({ row, href, onOpenDetails }: CandidateCellProps) {
  return (
    <td>
      <div className="submissions-stack">
        {href === null ? (
          <button type="button" className="submissions-name submissions-name-button" aria-label={TEXT.openDetails(row.name)} title={row.name} onClick={onOpenDetails}>
            {row.name}
          </button>
        ) : (
          <Link className="submissions-name" href={href} aria-label={TEXT.openReview(row.name)} title={row.name}>
            {row.name}
          </Link>
        )}
        <span className="submissions-sub" title={row.email}>{row.email}</span>
        {/* A phone has no Status column: the chip sits under the email there. */}
        <StatusChipView view={row.status} className="submissions-status-inline" />
      </div>
    </td>
  );
}
