"use client";

import { useState, useTransition } from "react";
import { setDecisionAction } from "../../app/r/submissions/actions.ts";
import { decisionInputSchema, type DecisionKey } from "../../lib/decisions/schema.ts";
import { DECISION_OPTIONS, DECISION_TONES } from "../../lib/decisions/view.ts";
import { Select } from "../admin/ui/field.tsx";
import { SUBMISSIONS_TEXT as TEXT } from "./texts.ts";

interface DecisionCellProps {
  readonly reviewId: string;
  readonly name: string;
  readonly decision: DecisionKey;
}

/**
 * The Decision dropdown of one row: Pending, Advance or Reject. A choice is saved at once and the
 * cell shows it; when the save is refused the cell goes back and says why under the control.
 */
export function DecisionCell({ reviewId, name, decision }: DecisionCellProps) {
  const [shown, setShown] = useState(decision);
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const choose = (raw: string) => {
    const next = decisionInputSchema.safeParse(raw);
    if (!next.success || next.data === shown) return;
    const previous = shown;
    setShown(next.data);
    setMessage(null);
    startTransition(async () => {
      const result = await setDecisionAction(reviewId, next.data);
      if (result.ok) {
        setShown(result.decision);
        return;
      }
      setShown(previous);
      setMessage(result.message);
    });
  };

  return (
    <td className="submissions-decision-cell">
      <Select aria-label={TEXT.decisionFor(name)} className="submissions-decision" data-tone={DECISION_TONES[shown]} value={shown} disabled={isPending} onChange={(event) => choose(event.target.value)}>
        {DECISION_OPTIONS.map((option) => (
          <option key={option.key} value={option.key} disabled={option.key === shown}>
            {option.label}
          </option>
        ))}
      </Select>
      {message === null ? null : (
        <span className="submissions-decision-error" role="alert">
          {message}
        </span>
      )}
    </td>
  );
}
