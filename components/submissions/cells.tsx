import Link from "next/link";
import type { SubmissionListRow } from "../../lib/submissions/row.ts";
import { StatusChipView } from "../admin/ui/status-chip.tsx";
import { SUBMISSIONS_TEXT as TEXT } from "./texts.ts";

/** Name on top, email below; the name links to the review (with the list it came from) when there is one. */
export function CandidateCell({ row, href }: { readonly row: SubmissionListRow; readonly href: string | null }) {
  return (
    <td>
      <div className="submissions-stack">
        {href === null ? (
          <span className="submissions-name">{row.name}</span>
        ) : (
          <Link className="submissions-name" href={href} aria-label={TEXT.openReview(row.name)}>
            {row.name}
          </Link>
        )}
        <span className="submissions-sub">{row.email}</span>
        {/* A phone has no Status column: the chip sits under the email there. */}
        <StatusChipView view={row.status} className="submissions-status-inline" detail="under" />
      </div>
    </td>
  );
}
