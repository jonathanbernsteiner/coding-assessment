"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState, useTransition } from "react";
import { logInWithCodeAction, startOverAction } from "../../app/r/login/actions.ts";
import { sendLoginEmailCodeAction } from "../../app/r/login/second-step-actions.ts";
import type { FormState } from "../../lib/team/forms.ts";
import { Button } from "../admin/ui/button.tsx";
import { Field, Input } from "../admin/ui/field.tsx";
import { LOGIN_CODE_TEXT } from "./security-texts.ts";

interface LoginCodeFormProps {
  readonly next: string;
  /** Email sending is on: "Email me a code", the backup to the app. */
  readonly isMailReady: boolean;
  /** Back to email and password (the code step expired, or Start over). */
  readonly onStartOver: () => void;
}

const INITIAL: FormState = { error: null, step: "code" };

/** What "Email me a code" answered, as the line under it. */
const EMAIL_LINES = { sent: LOGIN_CODE_TEXT.emailSent, "rate-limited": LOGIN_CODE_TEXT.emailLimit, unavailable: LOGIN_CODE_TEXT.emailUnavailable } as const;

/** The second step of a login with two-factor on: the code from the app, a recovery code, or (email on) a code by email. */
export function LoginCodeForm({ next, isMailReady, onStartOver }: LoginCodeFormProps) {
  const [state, action, isPending] = useActionState(logInWithCodeAction, INITIAL);
  const [isLeaving, startLeaving] = useTransition();
  const [isEmailing, startEmailing] = useTransition();
  const [emailLine, setEmailLine] = useState<string | null>(null);
  const emailMe = () =>
    startEmailing(async () => {
      const result = await sendLoginEmailCodeAction();
      setEmailLine(result.ok ? EMAIL_LINES[result.answer] : result.message);
    });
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
    <form className="ui-card team-auth-card" action={action} noValidate>
      <h1 className="team-auth-title">{LOGIN_CODE_TEXT.title}</h1>
      <p className="team-hint">{isMailReady ? LOGIN_CODE_TEXT.introWithEmail : LOGIN_CODE_TEXT.intro}</p>
      <input type="hidden" name="next" value={next} />
      <Field label={LOGIN_CODE_TEXT.code}>
        <Input name="code" autoComplete="one-time-code" inputMode="text" maxLength={32} required autoFocus disabled={hasExpired} />
      </Field>
      {state.error === null ? null : <p className="error" role="alert">{state.error}</p>}
      {hasExpired ? null : <Button type="submit" variant="primary" isBusy={isPending}>{isPending ? LOGIN_CODE_TEXT.verifying : LOGIN_CODE_TEXT.verify}</Button>}
      {isMailReady && !hasExpired ? (
        <button type="button" className="team-auth-link" onClick={emailMe} disabled={isEmailing}>{isEmailing ? LOGIN_CODE_TEXT.emailing : LOGIN_CODE_TEXT.emailMe}</button>
      ) : null}
      {emailLine === null ? null : <p className="team-hint" role="status">{emailLine}</p>}
      <button type="button" className="team-auth-link" onClick={startOver} disabled={isLeaving}>{LOGIN_CODE_TEXT.startOver}</button>
    </form>
  );
}
