"use client";

import { ConfirmDialog, type ConfirmText } from "./confirm-dialog.tsx";

/** The confirm before submitting. */
const SUBMIT_CONFIRM = {
  title: "Submit?",
  text: "We save the current state of your repository and shut the workspace down. You cannot edit anything afterwards.",
  cancel: "Cancel",
  confirm: "OK",
} as const satisfies ConfirmText;

interface ConfirmProps {
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}

/** Asks before the submit, in the page instead of a native confirm. */
export function SubmitConfirm({ onCancel, onConfirm }: ConfirmProps) {
  return <ConfirmDialog id="submit-confirm" text={SUBMIT_CONFIRM} onCancel={onCancel} onConfirm={onConfirm} />;
}
