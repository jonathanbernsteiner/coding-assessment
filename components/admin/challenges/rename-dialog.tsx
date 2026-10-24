"use client";

import { type FormEvent, useState, useTransition } from "react";
import { renameChallengeAction } from "../../../app/r/challenges/actions.ts";
import { Button } from "../ui/button.tsx";
import { Dialog, DialogFooter } from "../ui/dialog.tsx";
import { Field, Input } from "../ui/field.tsx";
import { CHALLENGE_TEXT } from "./texts.ts";

const TEXT = CHALLENGE_TEXT.list;
const MAX_TITLE_LENGTH = 80;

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
  const [error, setError] = useState<string | null>(null);
  const [isPending, startSave] = useTransition();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next = new FormData(event.currentTarget).get("title");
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
        <Field label={TEXT.renameLabel} error={error}>
          <Input name="title" defaultValue={title} required maxLength={MAX_TITLE_LENGTH} autoComplete="off" autoFocus />
        </Field>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{TEXT.cancel}</Button>
          <Button type="submit" variant="primary" isBusy={isPending}>{isPending ? TEXT.saving : TEXT.save}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
