"use client";

import { createContext, type ReactNode, useContext } from "react";
import type { DecisionKey } from "../../lib/decisions/schema.ts";
import { type DecisionChoice, useDecisionChoice } from "./use-decision-choice.ts";

const DecisionContext = createContext<{ readonly reviewId: string; readonly choice: DecisionChoice } | null>(null);

/** The review page's one decision state: the header's control and the Feedback one (panel or tab) read and set it together. */
export function DecisionProvider({ reviewId, decision, children }: { readonly reviewId: string; readonly decision: DecisionKey; readonly children: ReactNode }) {
  const choice = useDecisionChoice(reviewId, decision);
  return <DecisionContext value={{ reviewId, choice }}>{children}</DecisionContext>;
}

/** The shared state of this submission's decision; null outside a DecisionProvider for it. */
export function useSharedDecision(reviewId: string): DecisionChoice | null {
  const shared = useContext(DecisionContext);
  return shared !== null && shared.reviewId === reviewId ? shared.choice : null;
}
