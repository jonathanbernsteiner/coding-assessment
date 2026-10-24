"use client";

import { useActionState } from "react";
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

/** Set your password: twice, then straight in. The hidden email lets password managers save the pair. */
export function SetupForm({ action: setUp, name, email, purpose }: SetupFormProps) {
  const [state, action, isPending] = useActionState(setUp, INITIAL);
  return (
    <form className="ui-card team-auth-card" action={action}>
      <h1 className="team-auth-title">{purpose === "setup" ? TEAM_TEXT.setupTitle(name) : TEAM_TEXT.resetTitle(name)}</h1>
      <p className="team-hint">{TEAM_TEXT.setupText(email)}</p>
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      <Field label={TEAM_TEXT.newPassword} hint={TEAM_TEXT.newPasswordHint}>
        <Input type="password" name="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} required autoFocus />
      </Field>
      <Field label={TEAM_TEXT.confirmPassword}>
        <Input type="password" name="confirm" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} required />
      </Field>
      {state.error === null ? null : <p className="error" role="alert">{state.error}</p>}
      <Button type="submit" variant="primary" isBusy={isPending}>{isPending ? TEAM_TEXT.saving : TEAM_TEXT.savePassword}</Button>
    </form>
  );
}
