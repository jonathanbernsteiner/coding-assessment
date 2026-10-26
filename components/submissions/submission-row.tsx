"use client";

import { useRouter } from "next/navigation";
import type { MouseEvent } from "react";
import { formatDate } from "../../lib/format/dates.ts";
import type { SubmissionListRow } from "../../lib/submissions/row.ts";
import { CandidateActionsView } from "../admin/candidate-actions/menu.tsx";
import { useCandidateActions } from "../admin/candidate-actions/use-candidate-actions.ts";
import { StatusChipView } from "../admin/ui/status-chip.tsx";
import { hasOwnMeaning } from "../admin/ui/whole-target.ts";
import { CandidateCell } from "./cells.tsx";
import { MID_HIDDEN, OPTIONAL, ROLE_COLUMN, WIDE_ONLY } from "./columns.ts";
import { DecisionCell } from "./decision-cell.tsx";
import { ReviewersCell } from "./reviewers-cell.tsx";
import { SUBMISSIONS_TEXT as TEXT } from "./texts.ts";

const DASH = "—";

interface SubmissionRowProps {
  readonly row: SubmissionListRow;
  /** The review, carrying the list the row sits in; null before there is anything to review. */
  readonly href: string | null;
  /** False on an assessment's tab, where every row has the same assessment and role. */
  readonly showAssessment: boolean;
}

/**
 * One candidate: the whole row is the target, like a board card: it opens the review
 * once there is one (Cmd or Ctrl click in a new tab), else Candidate details. The "⋯" menu shares the
 * row's dialogs.
 */
export function SubmissionRow({ row, href, showAssessment }: SubmissionRowProps) {
  const router = useRouter();
  const actions = useCandidateActions(row.actions);
  const openDetails = () => actions.choose("details");
  const open = (event: MouseEvent<HTMLTableRowElement>) => {
    if (hasOwnMeaning(event.target)) return;
    if (href === null) openDetails();
    else if (event.metaKey || event.ctrlKey) window.open(href, "_blank", "noopener");
    else router.push(href);
  };
  return (
    <tr className="submissions-row is-clickable" onClick={open}>
      <CandidateCell row={row} href={href} onOpenDetails={openDetails} />
      {showAssessment ? (
        <td className={`${OPTIONAL} ${MID_HIDDEN}`}>
          <span className="submissions-assessment-name" title={row.challengeTitle}>{row.challengeTitle}</span>
        </td>
      ) : null}
      {showAssessment ? (
        <td className={`${OPTIONAL} ${WIDE_ONLY} ${ROLE_COLUMN}`}>
          <span className="submissions-role-name" title={row.roleTitle}>{row.roleTitle}</span>
        </td>
      ) : null}
      <td className={OPTIONAL}>
        <StatusChipView view={row.status} />
      </td>
      <td className={`${OPTIONAL} ${MID_HIDDEN} submissions-date-cell`}>{row.submittedAt === null ? <span className="submissions-sub">{DASH}</span> : formatDate(row.submittedAt)}</td>
      {row.hasSubmission ? (
        <DecisionCell reviewId={row.reviewId} name={row.name} decision={row.decision} />
      ) : (
        <td className="submissions-decision-cell">
          <span className="submissions-sub" title={TEXT.noDecisionYet}>
            {DASH}
          </span>
        </td>
      )}
      <ReviewersCell reviewers={row.reviewers} className={`${OPTIONAL} ${WIDE_ONLY} ${MID_HIDDEN}`} />
      <td className="submissions-menu-cell">
        <CandidateActionsView candidate={row.actions} actions={actions} />
      </td>
    </tr>
  );
}
