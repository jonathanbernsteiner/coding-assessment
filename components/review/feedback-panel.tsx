import type { DecisionKey } from "../../lib/decisions/schema.ts";
import type { HistoryEntry } from "../../lib/history/timeline.ts";
import { VERDICT_MESSAGES } from "../../lib/verdicts/rules.ts";
import type { VerdictView } from "../../lib/verdicts/view.ts";
import { DecisionSelect } from "../decisions/decision-select.tsx";
import { CandidateHistory } from "../history/candidate-history.tsx";
import { VERDICT_TEXT } from "../verdicts/texts.ts";
import { VerdictForm } from "../verdicts/verdict-form.tsx";
import { VerdictList } from "../verdicts/verdict-list.tsx";
import { REVIEW_TEXT } from "./texts.ts";

interface FeedbackPanelProps {
  readonly reviewId: string;
  readonly name: string;
  readonly decision: DecisionKey;
  readonly verdicts: readonly VerdictView[];
  /** Verdicts are given on submitted assessments only. */
  readonly canGive: boolean;
  readonly history: readonly HistoryEntry[];
}

export function FeedbackPanel({ reviewId, name, decision, verdicts, canGive, history }: FeedbackPanelProps) {
  const own = verdicts.find((view) => view.isMine) ?? null;
  const others = verdicts.filter((view) => !view.isMine);
  return (
    <>
      <section className="dx-panel-section" aria-label={REVIEW_TEXT.decision}>
        <h3>{REVIEW_TEXT.decision}</h3>
        <DecisionSelect reviewId={reviewId} name={name} decision={decision} className="decision-select--panel" />
      </section>
      <section className="dx-panel-section verdicts" aria-label={VERDICT_TEXT.yourVerdict}>
        {canGive ? <VerdictForm reviewId={reviewId} own={own} /> : <p className="verdict-empty">{VERDICT_MESSAGES.notSubmitted}</p>}
      </section>
      <section className="dx-panel-section" aria-label={VERDICT_TEXT.otherReviewers}>
        <h3>{VERDICT_TEXT.otherReviewers}</h3>
        <VerdictList views={others} />
      </section>
      <section className="dx-panel-section" aria-label={REVIEW_TEXT.history}>
        <h3>{REVIEW_TEXT.history}</h3>
        <div className="review-history-box">
          <CandidateHistory entries={history} />
        </div>
      </section>
    </>
  );
}
