"use client";

import { type FormEvent, useState, useTransition } from "react";
import { changeRoleAction } from "../../app/r/settings/team/actions.ts";
import { ROLE_LABELS, TEAM_ROLES, type TeamRole } from "../../lib/team/schema.ts";
import { Button } from "../admin/ui/button.tsx";
import { Dialog, DialogFooter } from "../admin/ui/dialog.tsx";
import { Field, Select } from "../admin/ui/field.tsx";
import { TEAM_TEXT } from "./texts.ts";

interface ChangeRoleDialogProps {
  readonly member: { readonly id: string; readonly name: string; readonly role: TeamRole };
  readonly onDone: (message: string) => void;
  readonly onClose: () => void;
}

const ROLE_OPTIONS = TEAM_ROLES.map((role) => ({ value: role, label: ROLE_LABELS[role] }));

/** Change role: the custom Select Owner / Reviewer, Cancel and Save, which stays off until another role is picked (P3-14). The team always keeps an owner (lib/team/members.ts). */
export function ChangeRoleDialog({ member, onDone, onClose }: ChangeRoleDialogProps) {
  const [error, setError] = useState<string | null>(null);
  const [role, setRole] = useState<string>(member.role);
  const [isPending, startChange] = useTransition();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    startChange(async () => {
      setError(null);
      const result = await changeRoleAction(member.id, role);
      if (result.ok) onDone(result.message);
      else setError(result.message);
    });
  };

  return (
    <Dialog title={TEAM_TEXT.changeRoleTitle(member.name)} description={TEAM_TEXT.roleHint} onClose={onClose} size="sm">
      <form className="team-form" onSubmit={submit}>
        <Field label={TEAM_TEXT.role}>
          <Select name="role" aria-label={TEAM_TEXT.role} value={role} options={ROLE_OPTIONS} onChange={(event) => setRole(event.target.value)} />
        </Field>
        {error === null ? null : <p className="error" role="alert">{error}</p>}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{TEAM_TEXT.cancel}</Button>
          <Button type="submit" variant="primary" isBusy={isPending} disabled={role === member.role}>{isPending ? TEAM_TEXT.saving : TEAM_TEXT.saveRole}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
