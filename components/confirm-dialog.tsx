"use client";

import type { KeyboardEvent } from "react";

const CANCEL_KEY = "Escape";

export interface ConfirmText {
  readonly title: string;
  readonly text: string;
  readonly cancel: string;
  readonly confirm: string;
}

interface ConfirmDialogProps {
  /** Ties the title and text to the dialog for screen readers. */
  readonly id: string;
  readonly text: ConfirmText;
  /** A destructive action gets the danger button and the focus starts on Cancel. */
  readonly isDestructive?: boolean;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}

/**
 * The candidate pages' one confirm: a modal over the page, Cancel first and the action second. It never blocks the page, so automation and screenshots keep
 * working. Escape cancels.
 */
export function ConfirmDialog({ id, text, isDestructive = false, onCancel, onConfirm }: ConfirmDialogProps) {
  const cancelOnEscape = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === CANCEL_KEY) onCancel();
  };

  return (
    <div className="modal-backdrop">
      <div className="modal modal-confirm" role="alertdialog" aria-modal="true" aria-labelledby={`${id}-title`} aria-describedby={`${id}-text`} onKeyDown={cancelOnEscape}>
        <h2 id={`${id}-title`}>{text.title}</h2>
        <p id={`${id}-text`}>{text.text}</p>
        <div className="modal-footer">
          <button type="button" className="button ghost" onClick={onCancel} autoFocus={isDestructive}>{text.cancel}</button>
          <button type="button" className={isDestructive ? "button danger" : "button primary"} onClick={onConfirm} autoFocus={!isDestructive}>{text.confirm}</button>
        </div>
      </div>
    </div>
  );
}
