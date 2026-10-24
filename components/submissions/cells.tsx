import Link from "next/link";
import type { SubmissionListRow } from "../../lib/submissions/row.ts";
import { SUBMISSIONS_TEXT as TEXT } from "./texts.ts";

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
