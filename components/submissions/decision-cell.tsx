"use client";

import type { DecisionKey } from "../../lib/decisions/schema.ts";
import { DecisionSelect } from "../decisions/decision-select.tsx";

interface DecisionCellProps {
  readonly reviewId: string;
  readonly name: string;
  readonly decision: DecisionKey;
}

/** The Decision dropdown of one row: the shared control (components/decisions) in a cell. */
export function DecisionCell({ reviewId, name, decision }: DecisionCellProps) {
  return (
    <td className="submissions-decision-cell">
      <DecisionSelect reviewId={reviewId} name={name} decision={decision} />
    </td>
  );
}
