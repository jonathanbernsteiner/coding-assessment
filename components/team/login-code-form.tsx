"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useTransition } from "react";
import { logInWithCodeAction, startOverAction } from "../../app/r/login/actions.ts";
import type { FormState } from "../../lib/team/forms.ts";
import { Button } from "../admin/ui/button.tsx";
import { Field, Input } from "../admin/ui/field.tsx";
import { LOGIN_CODE_TEXT } from "./security-texts.ts";

interface LoginCodeFormProps {
  readonly next: string;
  /** Back to email and password (the code step expired, or Start over). */
  readonly onStartOver: () => void;
}

const INITIAL: FormState = { error: null, step: "code" };

/** The second step of a login with two-factor on: the code from the app, or a recovery code. */
export function LoginCodeForm({ next, onStartOver }: LoginCodeFormProps) {
  const [state, action, isPending] = useActionState(logInWithCodeAction, INITIAL);
  const [isLeaving, startLeaving] = useTransition();
  const router = useRouter();
  const { redirectTo } = state;
  useEffect(() => {
    if (redirectTo !== undefined) router.replace(redirectTo);
  }, [redirectTo, router]);
  const startOver = () =>
    startLeaving(async () => {
      await startOverAction();
      onStartOver();
    });
  const hasExpired = state.step === undefined && state.error !== null;
  return (
    <form className="ui-card team-auth-card" action={action}>
      <h1 className="team-auth-title">{LOGIN_CODE_TEXT.title}</h1>
      <p className="team-hint">{LOGIN_CODE_TEXT.intro}</p>
      <input type="hidden" name="next" value={next} />
      <Field label={LOGIN_CODE_TEXT.code}>
        <Input name="code" autoComplete="one-time-code" inputMode="text" maxLength={32} required autoFocus disabled={hasExpired} />
      </Field>
      {state.error === null ? null : <p className="error" role="alert">{state.error}</p>}
      {hasExpired ? null : <Button type="submit" variant="primary" isBusy={isPending}>{isPending ? LOGIN_CODE_TEXT.verifying : LOGIN_CODE_TEXT.verify}</Button>}
      <button type="button" className="team-auth-link" onClick={startOver} disabled={isLeaving}>{LOGIN_CODE_TEXT.startOver}</button>
    </form>
  );
}
