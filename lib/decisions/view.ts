/** The decision as the Submissions table shows it: label and chip tone. Pure. */
import { DECISIONS, type DecisionKey } from "./schema.ts";
import { DECISION_LABELS } from "./texts.ts";

/** Chip tones of components/admin/ui/chip-tones.ts: Pending slate, Advance green, Reject red. */
export const DECISION_TONES: Readonly<Record<DecisionKey, "neutral" | "good" | "bad">> = { pending: "neutral", advance: "good", reject: "bad" };

export interface DecisionView {
  readonly key: DecisionKey;
  readonly label: string;
  readonly tone: (typeof DECISION_TONES)[DecisionKey];
}

export const decisionViewOf = (decision: DecisionKey): DecisionView => ({ key: decision, label: DECISION_LABELS[decision], tone: DECISION_TONES[decision] });

/** Every choice of the dropdown, Pending first. */
export const DECISION_OPTIONS: readonly DecisionView[] = DECISIONS.map(decisionViewOf);
