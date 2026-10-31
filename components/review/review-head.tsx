import type { StatusView } from "../../lib/admin/list-status.ts";
import type { WalkEntry } from "../../lib/review/list-context.ts";
import { ChallengesIcon } from "../admin/ui/icons.tsx";
import { EntityChip } from "../admin/ui/entity-chip.tsx";
import { StatusChipView } from "../admin/ui/status-chip.tsx";
import { ReviewDecisionSelect } from "../decisions/decision-select.tsx";
import { ReviewSwitcher } from "./review-switcher.tsx";
import { REVIEW_TEXT } from "./texts.ts";

interface ReviewHeadProps {
  readonly reviewId: string;
  readonly name: string;
  readonly email: string;
  readonly challengeTitle: string;
  /** The shared status (lib/admin/list-status.ts), the chip every list shows. */
  readonly status: StatusView;
  /** The other candidates of the list, for the switcher; null on a test run (no switcher through real candidates). */
  readonly others: readonly WalkEntry[] | null;
  /** False on a test run and before submit: no control, as the Submissions table shows none then. */
  readonly canDecide: boolean;
}

/** The review's header: The Decision is the table's control, sharing one state with the Feedback one (line 143). */
export function ReviewHead({ reviewId, name, email, challengeTitle, status, others, canDecide }: ReviewHeadProps) {
  return (
    <header className="review-head" aria-label={REVIEW_TEXT.candidate}>
      {others === null ? (
        <h1 className="review-name">{name}</h1>
      ) : (
        <ReviewSwitcher others={others}>
          <h1 className="review-name">{name}</h1>
        </ReviewSwitcher>
      )}
      <div className="review-meta">
        <a className="review-meta-email" href={`mailto:${email}`}>{email}</a>
        <EntityChip icon={<ChallengesIcon />} title={REVIEW_TEXT.assessment} className="review-meta-challenge">
          {challengeTitle}
        </EntityChip>
        <StatusChipView view={status} />
        {canDecide ? <ReviewDecisionSelect reviewId={reviewId} name={name} place="header" className="decision-select--header" /> : null}
      </div>
    </header>
  );
}
