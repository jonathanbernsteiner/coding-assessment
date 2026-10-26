import { DECISION_LABELS, DECISIONS, type DecisionKey } from "./schema.ts";

export interface DecisionView {
  readonly key: DecisionKey;
  readonly label: string;
}

export const decisionViewOf = (decision: DecisionKey): DecisionView => ({ key: decision, label: DECISION_LABELS[decision] });

/** Every choice of the dropdown, Pending first. */
export const DECISION_OPTIONS: readonly DecisionView[] = DECISIONS.map(decisionViewOf);
