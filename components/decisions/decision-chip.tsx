import type { DecisionKey } from "../../lib/decisions/schema.ts";
import { decisionViewOf } from "../../lib/decisions/view.ts";
import { Chip } from "../admin/ui/chip.tsx";

/** The team's decision as a chip: Advance green, Reject red, Pending slate; where there is no dropdown (a board card, a dashboard row). */
export function DecisionChip({ decision }: { readonly decision: DecisionKey }) {
  const view = decisionViewOf(decision);
  return <Chip tone={view.tone}>{view.label}</Chip>;
}
