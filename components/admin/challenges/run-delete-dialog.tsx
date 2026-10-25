"use client";

import { Button } from "../ui/button.tsx";
import { Dialog, DialogFooter } from "../ui/dialog.tsx";
import { CHALLENGE_TEXT } from "./texts.ts";

const TEXT = CHALLENGE_TEXT.runs;

interface RunDeleteDialogProps {
  readonly name: string;
  readonly isPending: boolean;
  readonly error: string | null;
  readonly onConfirm: () => void;
  readonly onClose: () => void;
}

/** "Delete <run>?": the trash icon asks first; the run and its files go on Delete. */
export function RunDeleteDialog({ name, isPending, error, onConfirm, onClose }: RunDeleteDialogProps) {
  return (
    <Dialog title={TEXT.deleteTitle(name)} description={TEXT.deleteDescription} size="sm" onClose={onClose}>
      {error === null ? null : <p className="error" role="alert">{error}</p>}
      <DialogFooter>
        <Button variant="ghost" onClick={onClose}>{TEXT.cancel}</Button>
        <Button variant="danger" isBusy={isPending} onClick={onConfirm}>{TEXT.deleteConfirm}</Button>
      </DialogFooter>
    </Dialog>
  );
}
