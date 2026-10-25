"use client";

import { useActionState, useState } from "react";
import type { FormState } from "../../lib/team/forms.ts";
import { MIN_PASSWORD_LENGTH } from "../../lib/team/policy.ts";
import type { LinkPurpose } from "../../lib/team/schema.ts";
import { Button } from "../admin/ui/button.tsx";
import { Field, Input } from "../admin/ui/field.tsx";
import { TEAM_TEXT } from "./texts.ts";

interface SetupFormProps {
  /** The setup action with this link's token bound to it. */
  readonly action: (previous: FormState, data: FormData) => Promise<FormState>;
  readonly name: string;
  readonly email: string;
  readonly purpose: LinkPurpose;
}

const INITIAL: FormState = { error: null };

/** Set your password: twice, then straight in. The hidden email lets password managers save the pair. The fields are controlled, so a refused try keeps what was typed (a form action resets plain inputs). */
export function SetupForm({ action: setUp, name, email, purpose }: SetupFormProps) {
  const [state, action, isPending] = useActionState(setUp, INITIAL);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  return (
    <form className="ui-card team-auth-card" action={action}>
      <h1 className="team-auth-title">{purpose === "setup" ? TEAM_TEXT.setupTitle(name) : TEAM_TEXT.resetTitle(name)}</h1>
      <p className="team-hint">{TEAM_TEXT.setupText(email)}</p>
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      <Field label={TEAM_TEXT.newPassword} hint={TEAM_TEXT.newPasswordHint}>
        <Input type="password" name="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} required autoFocus value={password} onChange={(event) => setPassword(event.target.value)} />
      </Field>
      <Field label={TEAM_TEXT.confirmPassword} error={state.error}>
        <Input type="password" name="confirm" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} required value={confirm} onChange={(event) => setConfirm(event.target.value)} />
      </Field>
      {state.error === null ? null : <p className="error" role="alert" hidden>{state.error}</p>}
      <Button type="submit" variant="primary" isBusy={isPending}>{isPending ? TEAM_TEXT.saving : TEAM_TEXT.savePassword}</Button>
    </form>
  );
}
