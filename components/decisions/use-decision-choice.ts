"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useTransition } from "react";
import { setDecisionAction } from "../../app/r/submissions/actions.ts";
import { decisionInputSchema, type DecisionKey } from "../../lib/decisions/schema.ts";

/** How long "Saved" stays at the control. */
const SAVED_NOTICE_MS = 1_500;

/** One submission's decision as its controls show it: one state, however many controls read it. */
export interface DecisionChoice {
  readonly shown: DecisionKey;
  readonly isPending: boolean;
  /** Why the last save was refused; null after a good one. */
  readonly message: string | null;
  readonly isSaved: boolean;
  /** The control the last choice came from: "Saved" or the refusal shows there only. */
  readonly madeAt: string | null;
  readonly choose: (raw: string, place: string) => void;
}

/**
 * Pending, Advance or Reject on one submission: a choice shows at once and is saved; a refused save
 * puts the value back and says why. The stored decision (`decision`, from the server) takes over again
 * once nothing is saving, so a reload or another tab's save shows.
 */
export function useDecisionChoice(reviewId: string, decision: DecisionKey): DecisionChoice {
  const [shown, setShown] = useState(decision);
  const [message, setMessage] = useState<string | null>(null);
  const [isSaved, setSaved] = useState(false);
  const [madeAt, setMadeAt] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  useEffect(() => {
    if (!isPending) setShown(decision);
  }, [decision, isPending]);
  useEffect(() => {
    if (!isSaved) return;
    const timer = setTimeout(() => setSaved(false), SAVED_NOTICE_MS);
    return () => clearTimeout(timer);
  }, [isSaved]);

  const choose = useCallback(
    (raw: string, place: string) => {
      const next = decisionInputSchema.safeParse(raw);
      if (!next.success || next.data === shown) return;
      const previous = shown;
      setShown(next.data);
      setMadeAt(place);
      setMessage(null);
      setSaved(false);
      startTransition(async () => {
        const result = await setDecisionAction(reviewId, next.data);
        if (result.ok) {
          setShown(result.decision);
          setSaved(true);
          // The rest of the page (the status chip, the switcher, the history) catches up without holding the control; the action revalidated the other pages.
          router.refresh();
          return;
        }
        setShown(previous);
        setMessage(result.message);
      });
    },
    [reviewId, shown, router],
  );

  return { shown, isPending, message, isSaved, madeAt, choose };
}
