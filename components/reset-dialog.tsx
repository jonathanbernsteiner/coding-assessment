"use client";

import { type KeyboardEvent, useState } from "react";
import { CloseIcon, RotateCcwIcon } from "./icons.tsx";

/** The reset dialog. */
const RESET_DIALOG = {
  title: "Start over with a clean workspace?",
  text: "You get a fresh copy of the starter project. All files and commits made so far are lost for good, and the clock does not stop.",
  label: "Enter start over to confirm",
  phrase: "start over",
  cancel: "Cancel",
  confirm: "Reset workspace",
  close: "Close",
} as const;

const CANCEL_KEY = "Escape";

/** True once the typed text is the phrase (spaces at the ends and case aside). */
export const isResetConfirmed = (typed: string): boolean => typed.trim().toLowerCase() === RESET_DIALOG.phrase.toLowerCase();

interface ResetDialogProps {
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}

/**
 * Before Reset workspace throws everything away: the candidate types the
 * phrase; the red Reset workspace is off until it matches. × and Escape cancel.
 */
export function ResetDialog({ onCancel, onConfirm }: ResetDialogProps) {
  const [typed, setTyped] = useState("");
  const isConfirmed = isResetConfirmed(typed);
  const cancelOnEscape = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === CANCEL_KEY) onCancel();
  };
  return (
    <div className="modal-backdrop">
      <div className="modal modal-confirm" role="alertdialog" aria-modal="true" aria-labelledby="reset-title" aria-describedby="reset-text" onKeyDown={cancelOnEscape}>
        <div className="modal-head">
          <h2 id="reset-title">{RESET_DIALOG.title}</h2>
          <button type="button" className="icon-button" onClick={onCancel} aria-label={RESET_DIALOG.close} title={RESET_DIALOG.close}>
            <CloseIcon />
          </button>
        </div>
        <p id="reset-text">{RESET_DIALOG.text}</p>
        <label className="field">
          <span className="field-label">{RESET_DIALOG.label}</span>
          <input
            type="text"
            value={typed}
            placeholder={RESET_DIALOG.phrase}
            autoComplete="off"
            spellCheck={false}
            autoFocus
            onChange={(event) => setTyped(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && isConfirmed) onConfirm();
            }}
          />
        </label>
        <div className="modal-footer">
          <button type="button" className="button ghost" onClick={onCancel}>{RESET_DIALOG.cancel}</button>
          <button type="button" className="button danger" onClick={onConfirm} disabled={!isConfirmed}>
            <RotateCcwIcon />
            {RESET_DIALOG.confirm}
          </button>
        </div>
      </div>
    </div>
  );
}
