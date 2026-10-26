import type { DecisionKey } from "../../lib/decisions/schema.ts";
import { decisionViewOf } from "../../lib/decisions/view.ts";
import { Chip } from "../admin/ui/chip.tsx";

/** The team's decision as a plain grey chip, no colour for any of them; where there is no dropdown (a board card). */
export function DecisionChip({ decision }: { readonly decision: DecisionKey }) {
  return <Chip>{decisionViewOf(decision).label}</Chip>;
}
