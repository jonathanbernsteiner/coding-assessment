"use client";

import { type FormEvent, useState, useTransition } from "react";
import { changePasswordAction } from "../../app/r/settings/individual/actions.ts";
import { MIN_PASSWORD_LENGTH } from "../../lib/team/policy.ts";
import { Button } from "../admin/ui/button.tsx";
import { Dialog, DialogFooter } from "../admin/ui/dialog.tsx";
import { Field, Input } from "../admin/ui/field.tsx";
import { TEAM_TEXT } from "../team/texts.ts";
import { SETTINGS_TEXT } from "./texts.ts";

interface ChangePasswordDialogProps {
  readonly onDone: () => void;
  readonly onClose: () => void;
}

const TEXT = SETTINGS_TEXT.individual;

/** Change password: the current one, the new one twice, Cancel and Save password. Scrypt on the server, as every password. */
export function ChangePasswordDialog({ onDone, onClose }: ChangePasswordDialogProps) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startChange] = useTransition();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startChange(async () => {
      setError(null);
      const result = await changePasswordAction({ current: data.get("current"), password: data.get("password"), confirm: data.get("confirm") });
      if (result.ok) onDone();
      else setError(result.message);
    });
  };

  return (
    <Dialog title={TEXT.changePassword} description={TEXT.changePasswordText} onClose={onClose}>
      <form className="team-form" onSubmit={submit} onChange={() => setError(null)}>
        <Field label={TEXT.currentPassword}>
          <Input name="current" type="password" autoComplete="current-password" required autoFocus />
        </Field>
        <Field label={TEXT.newPassword} hint={TEAM_TEXT.newPasswordHint}>
          <Input name="password" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} required />
        </Field>
        <Field label={TEXT.confirmPassword}>
          <Input name="confirm" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} required />
        </Field>
        {error === null ? null : <p className="error" role="alert">{error}</p>}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{TEXT.cancel}</Button>
          <Button type="submit" variant="primary" isBusy={isPending}>{isPending ? SETTINGS_TEXT.saving : TEXT.savePassword}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
