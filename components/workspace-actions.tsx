"use client";

import { useEffect, useState, useTransition } from "react";
import { resetAction, submitAction } from "../app/c/[token]/actions.ts";
import { ResetDialog } from "./reset-dialog.tsx";
import { SubmitConfirm } from "./submit-confirm.tsx";

interface WorkspaceActionsProps {
  readonly token: string;
  /** Time is up or a reset runs: nothing to click. */
  readonly isLocked: boolean;
  readonly lastError: string | null;
  /** A submit or reset is under way: step 1 locks Open workspace meanwhile. */
  readonly onBusyChange?: (isBusy: boolean) => void;
}

type Confirming = "reset" | "submit" | null;

export const ACTION_TEXT = {
  reset: "Reset workspace",
  resetting: "Resetting…",
  submit: "Submit assessment",
  submitting: "Submitting…",
} as const;

interface ActionButton {
  readonly label: string;
  readonly isDisabled: boolean;
  readonly onClick?: () => void;
}

/**
 * The card's last row: under a divider, Reset workspace at the left in
 * the destructive outline, Submit assessment at the right. While booting both show, greyed.
 */
export function ActionButtons({ reset, submit }: { readonly reset: ActionButton; readonly submit: ActionButton }) {
  return (
    <div className="card-foot workspace-actions-row">
      <button type="button" className="button danger-outline" onClick={reset.onClick} disabled={reset.isDisabled}>
        {reset.label}
      </button>
      <button type="button" className="button primary" onClick={submit.onClick} disabled={submit.isDisabled}>
        {submit.label}
      </button>
    </div>
  );
}

/** Reset workspace and Submit assessment, each behind its confirm (reset throws work away, submit closes the workspace). */
export function WorkspaceActions({ token, isLocked, lastError, onBusyChange }: WorkspaceActionsProps) {
  const [error, setError] = useState(lastError);
  const [confirming, setConfirming] = useState<Confirming>(null);
  const [isSubmitting, startSubmit] = useTransition();
  const [isResetting, startReset] = useTransition();
  const isBusy = isLocked || isSubmitting || isResetting;

  useEffect(() => onBusyChange?.(isSubmitting || isResetting), [isSubmitting, isResetting, onBusyChange]);

  const runConfirmed = (start: typeof startSubmit, action: (token: string) => ReturnType<typeof submitAction>) =>
    start(async () => {
      setConfirming(null);
      setError(null);
      const result = await action(token);
      if (!result.ok) setError(result.message);
    });

  const cancel = () => setConfirming(null);

  return (
    <>
      {confirming === "reset" && !isBusy ? <ResetDialog onCancel={cancel} onConfirm={() => runConfirmed(startReset, resetAction)} /> : null}
      {confirming === "submit" && !isBusy ? <SubmitConfirm onCancel={cancel} onConfirm={() => runConfirmed(startSubmit, submitAction)} /> : null}
      <ActionButtons
        reset={{ label: isResetting ? ACTION_TEXT.resetting : ACTION_TEXT.reset, isDisabled: isBusy, onClick: () => setConfirming("reset") }}
        submit={{ label: isSubmitting ? ACTION_TEXT.submitting : ACTION_TEXT.submit, isDisabled: isBusy, onClick: () => setConfirming("submit") }}
      />
      {error ? <p role="alert" className="error">{error}</p> : null}
    </>
  );
}
