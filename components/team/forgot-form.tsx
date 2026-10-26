"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestResetAction } from "../../app/r/login/forgot/actions.ts";
import type { FormState } from "../../lib/team/forms.ts";
import { LOGIN_PATH } from "../../lib/team/auth-paths.ts";
import { Button } from "../admin/ui/button.tsx";
import { Field, Input } from "../admin/ui/field.tsx";
import { FORGOT_TEXT } from "./security-texts.ts";
import { TEAM_TEXT } from "./texts.ts";

const INITIAL: FormState = { error: null };

/** Forgot password: the email, then the same answer whether or not it belongs to a teammate. */
export function ForgotForm() {
  const [state, action, isPending] = useActionState(requestResetAction, INITIAL);
  const isDone = state.notice !== undefined;
  return (
    <form className="ui-card team-auth-card" action={action} noValidate>
      <h1 className="team-auth-title">{FORGOT_TEXT.title}</h1>
      {isDone ? <p className="team-hint" role="status">{state.notice}</p> : <p className="team-hint">{FORGOT_TEXT.intro}</p>}
      {isDone ? null : (
        <Field label={TEAM_TEXT.email}>
          <Input type="email" name="email" autoComplete="username" required autoFocus />
        </Field>
      )}
      {state.error === null ? null : <p className="error" role="alert">{state.error}</p>}
      {isDone ? null : <Button type="submit" variant="primary" isBusy={isPending}>{isPending ? FORGOT_TEXT.sending : FORGOT_TEXT.send}</Button>}
      <Link className="team-auth-link" href={LOGIN_PATH}>{FORGOT_TEXT.backToLogin}</Link>
    </form>
  );
}
