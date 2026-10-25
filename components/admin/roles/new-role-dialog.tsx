"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState, useTransition } from "react";
import { createRoleAction } from "../../../app/r/roles/actions.ts";
import { type KnownChoices, LOCATIONS, TEAMS } from "../../../lib/roles/options.ts";
import { type RoleForm, roleTitleLengthIssue } from "../../../lib/roles/schema.ts";
import { showToast } from "../candidate-actions/toast-bus.ts";
import { Button } from "../ui/button.tsx";
import { Dialog, DialogFooter } from "../ui/dialog.tsx";
import { RoleFields } from "./role-fields.tsx";
import { ROLE_TEXT } from "./texts.ts";

const EMPTY: RoleForm = { title: "", team: TEAMS[0], locations: [LOCATIONS[0]], employmentType: "full_time" };

/** New role: Title, Team, Location (one or more) and Employment type, then Create; the list shows the new row. */
export function NewRoleDialog({ known, onClose }: { readonly known: KnownChoices; readonly onClose: () => void }) {
  const router = useRouter();
  const [draft, setDraft] = useState<RoleForm>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startCreate] = useTransition();
  const change = (next: Partial<RoleForm>) => {
    setDraft((current) => ({ ...current, ...next }));
    setError(null);
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    startCreate(async () => {
      const result = await createRoleAction(draft);
      if (!result.ok) return setError(result.message);
      showToast({ title: ROLE_TEXT.toastCreated, detail: result.role.title });
      router.refresh();
      onClose();
    });
  };
  return (
    <Dialog title={ROLE_TEXT.newRole} description={ROLE_TEXT.newRoleHint} onClose={onClose}>
      <form className="admin-form" onSubmit={submit} noValidate>
        <RoleFields draft={draft} onChange={change} known={known} layout="stack" autoFocusTitle />
        {error === null ? null : <p className="error" role="alert">{error}</p>}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{ROLE_TEXT.cancel}</Button>
          <Button type="submit" variant="primary" isBusy={isPending} disabled={roleTitleLengthIssue(draft.title) !== null}>{isPending ? ROLE_TEXT.creating : ROLE_TEXT.create}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
