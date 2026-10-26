/**
 * The decision as every list shows it: its label, in the text colour. Pure.
 */
import { DECISIONS, type DecisionKey } from "./schema.ts";
import { DECISION_LABELS } from "./texts.ts";

export interface DecisionView {
  readonly key: DecisionKey;
  readonly label: string;
}

export const decisionViewOf = (decision: DecisionKey): DecisionView => ({ key: decision, label: DECISION_LABELS[decision] });

/** Every choice of the dropdown, Pending first. */
export const DECISION_OPTIONS: readonly DecisionView[] = DECISIONS.map(decisionViewOf);
