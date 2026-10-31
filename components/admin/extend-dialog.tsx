"use client";

import { type FormEvent, useState, useTransition } from "react";
import { extendAction } from "../../app/r/invites/actions.ts";
import type { CandidateCard, ExtendView } from "../../lib/admin/board.ts";
import { parseExtensionDays } from "../../lib/invite/extension-days.ts";
import { MAX_EXTENSION_DAYS, MAX_EXTENSION_REASON_LENGTH, MIN_EXTENSION_DAYS } from "../../lib/invite/schema.ts";
import { BOARD_TEXT } from "./texts.ts";
import { Button } from "./ui/button.tsx";
import { Dialog, DialogFooter } from "./ui/dialog.tsx";
import { Field, Input, Textarea } from "./ui/field.tsx";

interface ExtendDialogProps {
  readonly card: CandidateCard;
  readonly extend: ExtendView;
  readonly isMailReady: boolean;
  readonly onDone: (message: string) => void;
  readonly onClose: () => void;
}

/** "New deadline: …", or a warning when that day is already over. */
function Preview({ extend, days }: { readonly extend: ExtendView; readonly days: number }) {
  const option = extend.options.find((candidate) => candidate.days === days);
  if (option === undefined) return null;
  if (option.isPast) return <p className="error">That puts the deadline at {option.deadline}, which has already passed. Add more days.</p>;
  return <p className="muted">{BOARD_TEXT.newDeadline(option.deadline)}</p>;
}

function NotifyBox({ notify, onChange }: { readonly notify: boolean; readonly onChange: (notify: boolean) => void }) {
  return (
    <label className="consent">
      <input type="checkbox" checked={notify} onChange={(event) => onChange(event.target.checked)} />
      <span>
        {BOARD_TEXT.notify}
        <br />
        <span className="muted">{BOARD_TEXT.notifyHint}</span>
      </span>
    </label>
  );
}

/** Extend deadline: 1 to 30 extra days (checked as typed, the message inline), a reason, and the optional email with the new date. */
export function ExtendDialog({ card, extend, isMailReady, onDone, onClose }: ExtendDialogProps) {
  const [daysText, setDaysText] = useState(String(extend.defaultDays));
  const days = parseExtensionDays(daysText);
  const daysIssue = days === null ? BOARD_TEXT.daysRange(MIN_EXTENSION_DAYS, MAX_EXTENSION_DAYS) : null;
  const canNotify = extend.canNotify && isMailReady;
  const [notify, setNotify] = useState(canNotify);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [isPending, startExtend] = useTransition();
  // The button waits for a reason, so the browser never shows its own validation bubble.
  const hasReason = reason.trim() !== "";

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (days === null || !hasReason) return;
    startExtend(async () => {
      setError(null);
      const result = await extendAction(card.token, { days, reason, notify: canNotify && notify });
      if (result.ok) onDone(result.message);
      else setError(result.message);
    });
  };

  return (
    <Dialog title={BOARD_TEXT.extend} description={extend.intro} onClose={onClose}>
      <form className="admin-form" noValidate onSubmit={submit}>
        <Field label={BOARD_TEXT.extraDays} error={daysIssue}>
          <Input name="days" type="number" min={MIN_EXTENSION_DAYS} max={MAX_EXTENSION_DAYS} step={1} required value={daysText} onChange={(event) => setDaysText(event.target.value)} />
        </Field>
        {days === null ? null : <Preview extend={extend} days={days} />}
        <Field label={BOARD_TEXT.reason} marker={BOARD_TEXT.required}>
          <Textarea name="reason" rows={3} maxLength={MAX_EXTENSION_REASON_LENGTH} placeholder={BOARD_TEXT.reasonPlaceholder} required value={reason} onChange={(event) => setReason(event.target.value)} />
        </Field>
        {canNotify ? <NotifyBox notify={notify} onChange={setNotify} /> : null}
        {error === null ? null : <p className="error" role="alert">{error}</p>}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{BOARD_TEXT.cancel}</Button>
          <Button type="submit" variant="primary" isBusy={isPending} disabled={days === null || !hasReason}>{BOARD_TEXT.extendButton(days ?? extend.defaultDays, canNotify && notify)}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
