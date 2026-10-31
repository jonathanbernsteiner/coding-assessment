"use client";

import { type FormEvent, useState, useTransition } from "react";
import { reopenAction } from "../../../app/r/invites/candidate-actions.ts";
import type { CandidateCard } from "../../../lib/admin/board.ts";
import { formatDeadline } from "../../../lib/invite/deadline.ts";
import { DEFAULT_REOPEN_DAYS, MAX_REOPEN_DAYS, MAX_REOPEN_REASON_LENGTH, MIN_REOPEN_DAYS, type ReopenKind } from "../../../lib/invite/schema.ts";
import { reopenWindowEnd } from "../../../lib/walkthrough/window.ts";
import { ACTIONS_TEXT as TEXT } from "../texts.ts";
import { Button } from "../ui/button.tsx";
import { Dialog, DialogFooter } from "../ui/dialog.tsx";
import { Field, Input, Textarea } from "../ui/field.tsx";
import type { ToastMessage } from "./toast.tsx";

interface ReopenDialogProps {
  readonly card: CandidateCard;
  readonly kind: ReopenKind;
  readonly onDone: (message: ToastMessage) => void;
  readonly onClose: () => void;
}

const WORDING = {
  re_record: { title: TEXT.reopen.reRecordTitle, text: TEXT.reopen.reRecordText, notifyHint: TEXT.reopen.reRecordNotifyHint },
  missing_video: { title: TEXT.reopen.missingTitle, text: TEXT.reopen.missingText, notifyHint: TEXT.reopen.missingNotifyHint },
} as const;

/** "Window closes Oct 29, 2026 at 11:59 PM PT." for the days typed; nothing while the number is out of range. */
function WindowLine({ days }: { readonly days: number }) {
  if (!Number.isInteger(days) || days < MIN_REOPEN_DAYS || days > MAX_REOPEN_DAYS) return null;
  return <p className="muted">{TEXT.reopen.closes(formatDeadline(reopenWindowEnd(new Date(), days)))}</p>;
}

/** Record the walkthrough again and Ask for the missing video: days to record, a reason, the email tick, Reopen and email. */
export function ReopenDialog({ card, kind, onDone, onClose }: ReopenDialogProps) {
  const wording = WORDING[kind];
  const [days, setDays] = useState(DEFAULT_REOPEN_DAYS);
  const [notify, setNotify] = useState(card.canEmail);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [isPending, startReopen] = useTransition();
  const willNotify = card.canEmail && notify;
  // The button waits for a reason and a day count in range, no native validation bubble.
  const canReopen = reason.trim() !== "" && Number.isInteger(days) && days >= MIN_REOPEN_DAYS && days <= MAX_REOPEN_DAYS;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canReopen) return;
    startReopen(async () => {
      setError(null);
      const result = await reopenAction(card.token, { kind, days, reason, notify: willNotify });
      if (result.ok) onDone({ title: TEXT.reopen.doneTitle, detail: TEXT.reopen.done(result.name, result.until, result.isNotified) });
      else setError(result.message);
    });
  };

  return (
    <Dialog title={wording.title} description={wording.text(card.name)} onClose={onClose}>
      <form className="admin-form" noValidate onSubmit={submit}>
        <Field label={TEXT.reopen.days}>
          <Input name="days" type="number" min={MIN_REOPEN_DAYS} max={MAX_REOPEN_DAYS} step={1} required value={days} autoFocus onChange={(event) => setDays(Number(event.target.value))} />
        </Field>
        <WindowLine days={days} />
        <Field label={TEXT.reopen.reason} marker={TEXT.required}>
          <Textarea name="reason" rows={3} maxLength={MAX_REOPEN_REASON_LENGTH} placeholder={TEXT.reopen.reasonPlaceholder} required value={reason} onChange={(event) => setReason(event.target.value)} />
        </Field>
        {card.canEmail ? (
          <label className="ui-check">
            <input type="checkbox" checked={notify} onChange={(event) => setNotify(event.target.checked)} />
            <span className="ui-check-text">
              <span>{TEXT.reopen.notify}</span>
              <span className="ui-check-hint">{wording.notifyHint}</span>
            </span>
          </label>
        ) : null}
        {error === null ? null : <p className="error" role="alert">{error}</p>}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{TEXT.cancel}</Button>
          <Button type="submit" variant="primary" isBusy={isPending} disabled={!canReopen}>{TEXT.reopen.button(willNotify)}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
