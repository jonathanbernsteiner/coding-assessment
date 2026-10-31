"use client";

import { type FormEvent, useState, useTransition } from "react";
import { inviteMemberAction, type LinkActionResult } from "../../app/r/settings/team/actions.ts";
import { MAX_MEMBER_NAME_LENGTH, ROLE_OPTIONS } from "../../lib/team/schema.ts";
import { Button } from "../admin/ui/button.tsx";
import { Dialog, DialogFooter } from "../admin/ui/dialog.tsx";
import { Field, Input, Select } from "../admin/ui/field.tsx";
import { TEAM_TEXT } from "./texts.ts";

interface InviteDialogProps {
  readonly isMailReady: boolean;
  readonly onInvited: (result: LinkActionResult & { readonly ok: true }) => void;
  readonly onClose: () => void;
}

/** Invite teammate: Name, Email, Role; Send creates the member without a password and sends the 48 hour setup link. */
export function InviteDialog({ isMailReady, onInvited, onClose }: InviteDialogProps) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startInvite] = useTransition();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startInvite(async () => {
      setError(null);
      const result = await inviteMemberAction({ name: data.get("name"), email: data.get("email"), role: data.get("role") });
      if (result.ok) onInvited(result);
      else setError(result.message);
    });
  };

  return (
    <Dialog title={TEAM_TEXT.inviteTeammate} description={isMailReady ? TEAM_TEXT.inviteTextMail : TEAM_TEXT.inviteTextCopy} onClose={onClose}>
      <form className="team-form" onSubmit={submit}>
        <Field label={TEAM_TEXT.name}>
          <Input name="name" autoComplete="off" required maxLength={MAX_MEMBER_NAME_LENGTH} placeholder={TEAM_TEXT.namePlaceholder} autoFocus />
        </Field>
        <Field label={TEAM_TEXT.email}>
          <Input name="email" type="email" autoComplete="off" required placeholder={TEAM_TEXT.emailPlaceholder} />
        </Field>
        <Field label={TEAM_TEXT.role} hint={TEAM_TEXT.roleHint}>
          <Select name="role" aria-label={TEAM_TEXT.role} defaultValue="reviewer" options={ROLE_OPTIONS} />
        </Field>
        {error === null ? null : <p className="error" role="alert">{error}</p>}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{TEAM_TEXT.cancel}</Button>
          <Button type="submit" variant="primary" isBusy={isPending}>{isPending ? TEAM_TEXT.sending : TEAM_TEXT.send}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
