"use client";

import { type FormEvent, useState, useTransition } from "react";
import { renameChallengeAction } from "../../../app/r/challenges/actions.ts";
import { challengeTitleLengthIssue } from "../../../lib/challenges/schema.ts";
import { Button } from "../ui/button.tsx";
import { Dialog, DialogFooter } from "../ui/dialog.tsx";
import { Field, Input } from "../ui/field.tsx";
import { CHALLENGE_TEXT } from "./texts.ts";

const TEXT = CHALLENGE_TEXT.list;

interface RenameDialogProps {
  readonly id: string;
  readonly version: number;
  readonly title: string;
  readonly onClose: () => void;
  /** Called with the new title once it is saved. */
  readonly onRenamed: () => void;
}

/** Rename from the card menu (ref 24): one field, Cancel and Save. */
export function RenameDialog({ id, version, title, onClose, onRenamed }: RenameDialogProps) {
  const [next, setNext] = useState(title);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startSave] = useTransition();
  const lengthIssue = challengeTitleLengthIssue(next);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (lengthIssue !== null) return;
    startSave(async () => {
      setError(null);
      const result = await renameChallengeAction(id, version, next);
      if (!result.ok) return setError(result.message);
      onRenamed();
    });
  };

  return (
    <Dialog title={TEXT.renameTitle} description={TEXT.renameDescription} size="sm" onClose={onClose}>
      <form className="admin-form" onSubmit={submit}>
        <Field label={TEXT.renameLabel} error={lengthIssue ?? error}>
          <Input name="title" value={next} required autoComplete="off" autoFocus onChange={(event) => setNext(event.target.value)} />
        </Field>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{TEXT.cancel}</Button>
          <Button type="submit" variant="primary" isBusy={isPending} disabled={lengthIssue !== null}>{isPending ? TEXT.saving : TEXT.save}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
