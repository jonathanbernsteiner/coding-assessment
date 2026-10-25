"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import { logInAction } from "../../app/r/login/actions.ts";
import type { FormState } from "../../lib/team/forms.ts";
import { Button } from "../admin/ui/button.tsx";
import { Field, Input } from "../admin/ui/field.tsx";
import { TEAM_TEXT } from "./texts.ts";

interface LoginFormProps {
  /** Where to go after logging in (already checked by safeNextPath). */
  readonly next: string;
  /** Email may stay empty for the shared password while no owner has one. */
  readonly isBreakGlassOpen: boolean;
}

const INITIAL: FormState = { error: null };

/** Email and password; the server answers one message for every wrong combination. */
export function LoginForm({ next, isBreakGlassOpen }: LoginFormProps) {
  const [state, action, isPending] = useActionState(logInAction, INITIAL);
  const router = useRouter();
  const { redirectTo } = state;
  useEffect(() => {
    if (redirectTo !== undefined) router.replace(redirectTo);
  }, [redirectTo, router]);
  return (
    <form className="ui-card team-auth-card" action={action}>
      <h1 className="team-auth-title">{TEAM_TEXT.loginTitle}</h1>
      <input type="hidden" name="next" value={next} />
      <Field label={TEAM_TEXT.email}>
        <Input type="email" name="email" autoComplete="username" required={!isBreakGlassOpen} autoFocus />
      </Field>
      <Field label={TEAM_TEXT.password}>
        <Input type="password" name="password" autoComplete="current-password" required />
      </Field>
      {isBreakGlassOpen ? <p className="team-hint">{TEAM_TEXT.breakGlass}</p> : null}
      {state.error === null ? null : <p className="error" role="alert">{state.error}</p>}
      <Button type="submit" variant="primary" isBusy={isPending}>{isPending ? TEAM_TEXT.loggingIn : TEAM_TEXT.logIn}</Button>
    </form>
  );
}
