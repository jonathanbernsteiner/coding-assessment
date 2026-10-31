"use client";

import { type FormEvent, useState, useTransition } from "react";
import { updateDetailsAction } from "../../../app/r/invites/candidate-actions.ts";
import type { CandidateCard } from "../../../lib/admin/board.ts";
import { ACTIONS_TEXT as TEXT } from "../texts.ts";
import { Button } from "../ui/button.tsx";
import { Dialog, DialogFooter } from "../ui/dialog.tsx";
import { Field, Input } from "../ui/field.tsx";
import { StatusChipView } from "../ui/status-chip.tsx";
import type { ToastMessage } from "./toast.tsx";

const MAX_NAME_LENGTH = 200;

interface DetailsDialogProps {
  readonly card: CandidateCard;
  readonly onDone: (message: ToastMessage) => void;
  readonly onClose: () => void;
}

/** The read-only box under the fields: Status, Role, Source, Invited, and Started and Submitted once they happened. */
function Facts({ card }: { readonly card: CandidateCard }) {
  const rows: readonly (readonly [string, string | null])[] = [
    [TEXT.details.role, card.role],
    [TEXT.details.source, card.source],
    [TEXT.details.invited, card.invitedOn],
    [TEXT.details.started, card.startedAt],
    [TEXT.details.submitted, card.submittedAt],
  ];
  return (
    <dl className="details-facts">
      <div>
        <dt>{TEXT.details.status}</dt>
        <dd>
          <StatusChipView view={card.status} />
        </dd>
      </div>
      {rows.map(([label, value]) =>
        value === null ? null : (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ),
      )}
    </dl>
  );
}

/** "Candidate details": correct the name or email; a changed email shows a warning. */
export function DetailsDialog({ card, onDone, onClose }: DetailsDialogProps) {
  const [name, setName] = useState(card.name);
  const [email, setEmail] = useState(card.email);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startSave] = useTransition();
  const isEmailChanged = email.trim().toLowerCase() !== card.email;
  // Save waits for a change; what is wrong with it comes back as a red line, never a native bubble.
  const isChanged = name.trim() !== card.name || isEmailChanged;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isChanged) return;
    startSave(async () => {
      setError(null);
      const result = await updateDetailsAction(card.token, { name, email });
      if (result.ok) onDone({ title: TEXT.details.saved, detail: result.isEmailChanged && card.status.key === "invited" ? TEXT.details.emailResend : undefined });
      else setError(result.message);
    });
  };

  return (
    <Dialog title={TEXT.details.title} description={TEXT.details.text} onClose={onClose}>
      <form className="admin-form" noValidate onSubmit={submit}>
        <Field label={TEXT.details.name}>
          <Input name="name" value={name} required maxLength={MAX_NAME_LENGTH} autoComplete="off" onChange={(event) => setName(event.target.value)} />
        </Field>
        <Field label={TEXT.details.email}>
          <Input name="email" type="email" value={email} required autoComplete="off" onChange={(event) => setEmail(event.target.value)} />
        </Field>
        {isEmailChanged ? (
          <p className="details-warning" role="status">
            <span>{TEXT.details.emailWarning}</span>
            {card.status.key === "invited" ? <span>{TEXT.details.emailResend}</span> : null}
          </p>
        ) : null}
        <Facts card={card} />
        {error === null ? null : <p className="error" role="alert">{error}</p>}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{TEXT.cancel}</Button>
          <Button type="submit" variant="primary" isBusy={isPending} disabled={!isChanged}>{TEXT.details.save}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
