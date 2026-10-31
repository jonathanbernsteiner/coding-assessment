"use client";

import type { KeyboardEvent } from "react";
import { formatClock } from "../../lib/walkthrough/timing.ts";

/** The question before moving on early. */
export const MOVE_ON_CONFIRM = {
  title: "Finish this answer?",
  text: (remaining: string) => `There are ${remaining} left on this question.`,
  keep: "Keep answering",
  next: "Next",
} as const;

const CANCEL_KEY = "Escape";

interface MoveOnConfirmProps {
  /** Answer time this question still has; the line counts down while the dialog is open. */
  readonly remainingMs: number;
  readonly onKeepAnswering: () => void;
  readonly onNext: () => void;
}

/** In the page, never a native dialog: the recording and the clocks keep running underneath. Escape keeps answering. */
export function MoveOnConfirm({ remainingMs, onKeepAnswering, onNext }: MoveOnConfirmProps) {
  const keepOnEscape = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === CANCEL_KEY) onKeepAnswering();
  };

  return (
    <div className="modal-backdrop">
      <div
        className="modal modal-confirm"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="move-on-title"
        aria-describedby="move-on-text"
        onKeyDown={keepOnEscape}
      >
        <h2 id="move-on-title">{MOVE_ON_CONFIRM.title}</h2>
        <p id="move-on-text">{MOVE_ON_CONFIRM.text(formatClock(remainingMs))}</p>
        <div className="modal-footer">
          <button type="button" className="button ghost" onClick={onKeepAnswering} autoFocus>{MOVE_ON_CONFIRM.keep}</button>
          <button type="button" className="button primary" onClick={onNext}>{MOVE_ON_CONFIRM.next}</button>
        </div>
      </div>
    </div>
  );
}
