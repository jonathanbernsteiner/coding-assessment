"use client";

import { type FormEvent, useState, useTransition } from "react";
import { withdrawAction } from "../../../app/r/invites/candidate-actions.ts";
import type { CandidateCard } from "../../../lib/admin/board.ts";
import { MAX_WITHDRAW_REASON_LENGTH } from "../../../lib/invite/schema.ts";
import { ACTIONS_TEXT as TEXT } from "../texts.ts";
import { Button } from "../ui/button.tsx";
import { Dialog, DialogFooter } from "../ui/dialog.tsx";
import { Field, Textarea } from "../ui/field.tsx";
import type { ToastMessage } from "./toast.tsx";

interface WithdrawDialogProps {
  readonly card: CandidateCard;
  readonly onDone: (message: ToastMessage) => void;
  readonly onClose: () => void;
}

/** "Mark as withdrawn": a reason, then the candidate leaves the board and the lists (the Withdrawn filter shows them). */
export function WithdrawDialog({ card, onDone, onClose }: WithdrawDialogProps) {
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [isPending, startWithdraw] = useTransition();
  // The button waits for a reason: no native validation bubble.
  const hasReason = reason.trim() !== "";

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!hasReason) return;
    startWithdraw(async () => {
      setError(null);
      const result = await withdrawAction(card.token, { reason });
      if (result.ok) onDone({ title: TEXT.withdraw.done(card.name), detail: TEXT.withdraw.doneHint });
      else setError(result.message);
    });
  };

  return (
    <Dialog title={TEXT.withdraw.title} description={TEXT.withdraw.text(card.name)} onClose={onClose}>
      <form className="admin-form" noValidate onSubmit={submit}>
        <Field label={TEXT.withdraw.reason} marker={TEXT.required}>
          <Textarea name="reason" rows={3} maxLength={MAX_WITHDRAW_REASON_LENGTH} placeholder={TEXT.withdraw.reasonPlaceholder} required autoFocus value={reason} onChange={(event) => setReason(event.target.value)} />
        </Field>
        {error === null ? null : <p className="error" role="alert">{error}</p>}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{TEXT.cancel}</Button>
          <Button type="submit" variant="primary" isBusy={isPending} disabled={!hasReason}>{TEXT.withdraw.button}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
