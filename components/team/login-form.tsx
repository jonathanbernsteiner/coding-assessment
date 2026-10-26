"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { logInAction } from "../../app/r/login/actions.ts";
import type { FormState } from "../../lib/team/forms.ts";
import { FORGOT_PASSWORD_PATH } from "../../lib/team/auth-paths.ts";
import { Button } from "../admin/ui/button.tsx";
import { Field, Input } from "../admin/ui/field.tsx";
import type { SecondStep } from "../../lib/team/login.ts";
import { LoginCodeForm } from "./login-code-form.tsx";
import { LoginSetupForm } from "./login-setup-form.tsx";
import { pageTitle } from "../../lib/admin/page-title.ts";
import { FORGOT_TEXT, LOGIN_TITLES } from "./security-texts.ts";
import { TEAM_TEXT } from "./texts.ts";

interface LoginFormProps {
  /** Where to go after logging in (already checked by safeNextPath). */
  readonly next: string;
  /** Email may stay empty for the shared password while no owner has one. */
  readonly isBreakGlassOpen: boolean;
  /** A login is past its password (its cookie is live): open on the code step or the two-factor set-up. */
  readonly openStep: SecondStep | null;
  /** Email sending is on: the code step offers "Email me a code". */
  readonly isMailReady: boolean;
}

const INITIAL: FormState = { error: null };

/** Email and password, then the two-factor code when it is on; the server answers one message for every wrong combination. */
export function LoginForm({ next, isBreakGlassOpen, openStep, isMailReady }: LoginFormProps) {
  const [state, action, isPending] = useActionState(logInAction, INITIAL);
  const [secondStep, setSecondStep] = useState<SecondStep | null>(openStep);
  // Controlled, so a refused try keeps the email.
  const [email, setEmail] = useState("");
  const router = useRouter();
  const { redirectTo, step } = state;
  useEffect(() => {
    if (redirectTo !== undefined) router.replace(redirectTo);
  }, [redirectTo, router]);
  useEffect(() => {
    if (step !== undefined) setSecondStep(step);
  }, [step]);
  useEffect(() => {
    document.title = pageTitle(LOGIN_TITLES[secondStep ?? "password"]);
  }, [secondStep]);
  if (secondStep === "setup") return <LoginSetupForm next={next} onStartOver={() => setSecondStep(null)} />;
  if (secondStep === "code") return <LoginCodeForm next={next} isMailReady={isMailReady} onStartOver={() => setSecondStep(null)} />;
  return (
    <form className="ui-card team-auth-card" action={action} noValidate>
      <h1 className="team-auth-title">{TEAM_TEXT.loginTitle}</h1>
      <input type="hidden" name="next" value={next} />
      <Field label={TEAM_TEXT.email}>
        <Input type="email" name="email" autoComplete="username" required={!isBreakGlassOpen} autoFocus value={email} onChange={(event) => setEmail(event.target.value)} />
      </Field>
      <Field label={TEAM_TEXT.password}>
        <Input type="password" name="password" autoComplete="current-password" required />
      </Field>
      {isBreakGlassOpen ? <p className="team-hint">{TEAM_TEXT.breakGlass}</p> : null}
      {state.error === null ? null : <p className="error" role="alert">{state.error}</p>}
      <Button type="submit" variant="primary" isBusy={isPending}>{isPending ? TEAM_TEXT.loggingIn : TEAM_TEXT.logIn}</Button>
      <Link className="team-auth-link" href={FORGOT_PASSWORD_PATH}>{FORGOT_TEXT.link}</Link>
    </form>
  );
}
