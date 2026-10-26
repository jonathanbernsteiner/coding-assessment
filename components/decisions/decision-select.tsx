"use client";

import type { DecisionKey } from "../../lib/decisions/schema.ts";
import { DECISION_OPTIONS } from "../../lib/decisions/view.ts";
import { classNames } from "../admin/ui/class-names.ts";
import { Select } from "../admin/ui/field.tsx";
import { useSharedDecision } from "./decision-provider.tsx";
import { DECISION_TEXT } from "./texts.ts";
import { type DecisionChoice, useDecisionChoice } from "./use-decision-choice.ts";
import "./decisions.css";

/** Where a control sits; the table's rows each have their own state, so one place is enough there. */
const TABLE_PLACE = "table";

interface DecisionControlProps {
  /** The candidate, for the control's name. */
  readonly name: string;
  readonly choice: DecisionChoice;
  readonly place: string;
  readonly className?: string;
}

/**
 * The dropdown itself, reading a decision state. A choice simply shows, in the text colour, with no "Saved"
 * note; a refusal shows at the
 * control the choice came from.
 */
function DecisionControl({ name, choice, place, className }: DecisionControlProps) {
  const { shown, isPending, message, madeAt, choose } = choice;
  return (
    <span className={classNames("decision-select", className)}>
      <Select aria-label={DECISION_TEXT.decisionFor(name)} className="decision-select-control" value={shown} disabled={isPending} onChange={(event) => choose(event.target.value, place)}>
        {DECISION_OPTIONS.map((option) => (
          <option key={option.key} value={option.key} disabled={option.key === shown}>
            {option.label}
          </option>
        ))}
      </Select>
      {message !== null && madeAt === place ? (
        <span className="decision-select-error" role="alert">
          {message}
        </span>
      ) : null}
    </span>
  );
}

interface DecisionSelectProps {
  readonly reviewId: string;
  readonly name: string;
  readonly decision: DecisionKey;
  readonly className?: string;
}

/**
 * The Decision dropdown of one Submissions row: Pending, Advance or Reject. A choice is
 * saved at once and shown; when the save is refused the control goes back and says why under it.
 */
export function DecisionSelect({ reviewId, name, decision, className }: DecisionSelectProps) {
  const choice = useDecisionChoice(reviewId, decision);
  return <DecisionControl name={name} choice={choice} place={TABLE_PLACE} className={className} />;
}

interface ReviewDecisionSelectProps {
  readonly reviewId: string;
  readonly name: string;
  /** "header" or "feedback": where a refusal shows. */
  readonly place: string;
  readonly className?: string;
}

/**
 * The same dropdown on the review page: the header's and the Feedback one (panel or tab)
 * read one state (DecisionProvider), so a choice in either shows in both at once and is saved once.
 */
export function ReviewDecisionSelect({ reviewId, name, place, className }: ReviewDecisionSelectProps) {
  const choice = useSharedDecision(reviewId);
  if (choice === null) throw new Error(`ReviewDecisionSelect needs a DecisionProvider for review ${reviewId}`);
  return <DecisionControl name={name} choice={choice} place={place} className={className} />;
}
