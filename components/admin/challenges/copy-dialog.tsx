"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState, useTransition } from "react";
import { copyChallengeAction } from "../../../app/r/assessments/actions.ts";
import { challengeTitleLengthIssue } from "../../../lib/challenges/schema.ts";
import { showToast } from "../candidate-actions/toast-bus.ts";
import { Button } from "../ui/button.tsx";
import { Dialog, DialogFooter } from "../ui/dialog.tsx";
import { Field, Input, Select } from "../ui/field.tsx";
import { CHALLENGE_TEXT } from "./texts.ts";

const TEXT = CHALLENGE_TEXT.copy;

interface CopyDialogProps {
  readonly id: string;
  readonly title: string;
  /** Every role but the assessment's own. */
  readonly roles: readonly string[];
  readonly onClose: () => void;
}

/** Copy to role: the role it should also serve and the copy's title; the list then shows the copy's card and a toast says where it went (a toast before a page change would be gone before the next page shows). */
export function CopyDialog({ id, title, roles, onClose }: CopyDialogProps) {
  const router = useRouter();
  const [role, setRole] = useState(roles[0] ?? "");
  const [name, setName] = useState(TEXT.titleFor(title, roles[0] ?? ""));
  const [isNameEdited, setNameEdited] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startCopy] = useTransition();
  const lengthIssue = challengeTitleLengthIssue(name);
  const pickRole = (next: string) => {
    setRole(next);
    if (!isNameEdited) setName(TEXT.titleFor(title, next));
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    startCopy(async () => {
      setError(null);
      const result = await copyChallengeAction(id, { roleTitle: role, title: name });
      if (!result.ok) return setError(result.message);
      showToast({ title: TEXT.toast, detail: TEXT.toastDetail(name.trim(), role) });
      onClose();
      router.refresh();
    });
  };
  return (
    <Dialog title={TEXT.title(title)} description={TEXT.description} onClose={onClose}>
      <form className="admin-form" onSubmit={submit} noValidate>
        {roles.length === 0 ? <p className="notice-line">{TEXT.noOtherRole}</p> : null}
        <Field label={TEXT.role}>
          <Select name="role" value={role} disabled={roles.length === 0} options={roles.map((item) => ({ value: item, label: item }))} onChange={(event) => pickRole(event.target.value)} />
        </Field>
        <Field label={TEXT.name} error={lengthIssue}>
          <Input name="title" value={name} autoComplete="off" onChange={(event) => { setName(event.target.value); setNameEdited(true); }} />
        </Field>
        {error === null ? null : <p className="error" role="alert">{error}</p>}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{TEXT.cancel}</Button>
          <Button type="submit" variant="primary" isBusy={isPending} disabled={roles.length === 0 || lengthIssue !== null}>{isPending ? TEXT.copying : TEXT.copy}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
