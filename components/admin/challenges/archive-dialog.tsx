"use client";

import { Button } from "../ui/button.tsx";
import { Dialog, DialogFooter } from "../ui/dialog.tsx";
import { CHALLENGE_TEXT } from "./texts.ts";

const TEXT = CHALLENGE_TEXT.list;

interface ArchiveDialogProps {
  readonly title: string;
  readonly isPending: boolean;
  readonly error: string | null;
  readonly onConfirm: () => void;
  readonly onClose: () => void;
}

/** "Archive <title>?": Archive asks first, since an archived challenge is offered in no invite. */
export function ArchiveDialog({ title, isPending, error, onConfirm, onClose }: ArchiveDialogProps) {
  return (
    <Dialog title={TEXT.archiveTitle(title)} description={TEXT.archiveDescription} size="sm" onClose={onClose}>
      {error === null ? null : <p className="error" role="alert">{error}</p>}
      <DialogFooter>
        <Button variant="ghost" onClick={onClose}>{TEXT.cancel}</Button>
        <Button variant="primary" isBusy={isPending} onClick={onConfirm}>{TEXT.archiveConfirm}</Button>
      </DialogFooter>
    </Dialog>
  );
}
