"use client";

import { useState, useTransition } from "react";
import { forceDeleteAction } from "../../../app/r/invites/candidate-actions.ts";
import type { CandidateCard } from "../../../lib/admin/board.ts";
import { ACTIONS_TEXT as TEXT } from "../texts.ts";
import { Button } from "../ui/button.tsx";
import { Dialog, DialogFooter } from "../ui/dialog.tsx";
import type { ToastMessage } from "./toast.tsx";

interface ForceDeleteDialogProps {
  readonly card: CandidateCard;
  readonly onDone: (message: ToastMessage) => void;
  readonly onClose: () => void;
}

/** "Force delete <name>?": the confirm dialog in the destructive style; deletes the invite, files, verdicts, decision and history. */
export function ForceDeleteDialog({ card, onDone, onClose }: ForceDeleteDialogProps) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startDelete] = useTransition();

  const remove = () =>
    startDelete(async () => {
      setError(null);
      const result = await forceDeleteAction(card.token);
      if (result.ok) onDone({ title: TEXT.forceDelete.done(result.message) });
      else setError(result.message);
    });

  return (
    <Dialog title={TEXT.forceDelete.title(card.name)} description={TEXT.forceDelete.text} size="sm" onClose={onClose}>
      <p className="ui-dialog-irreversible">{TEXT.forceDelete.irreversible}</p>
      {error === null ? null : <p className="error" role="alert">{error}</p>}
      <DialogFooter>
        <Button variant="ghost" onClick={onClose} autoFocus>{TEXT.cancel}</Button>
        <Button variant="danger" onClick={remove} isBusy={isPending}>{TEXT.forceDelete.button}</Button>
      </DialogFooter>
    </Dialog>
  );
}
