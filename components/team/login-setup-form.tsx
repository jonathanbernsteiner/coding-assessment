"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState, useTransition } from "react";
import { startOverAction } from "../../app/r/login/actions.ts";
import { beginLoginSetupAction, confirmLoginSetupAction, finishLoginSetupAction, type LoginSetupStart } from "../../app/r/login/second-step-actions.ts";
import { Button } from "../admin/ui/button.tsx";
import { Field, Input } from "../admin/ui/field.tsx";
import { LOGIN_CODE_TEXT, LOGIN_SETUP_TEXT, TWO_FACTOR_TEXT } from "./security-texts.ts";

interface LoginSetupFormProps {
  readonly next: string;
  readonly onStartOver: () => void;
}

type Started = Extract<LoginSetupStart, { ok: true }>;

/** The QR code, one SVG path drawn from the server's matrix. */
function QrCode({ qr }: { readonly qr: Started["qr"] }) {
  return (
    <svg className="two-factor-qr" viewBox={`0 0 ${qr.size} ${qr.size}`} role="img" aria-label={TWO_FACTOR_TEXT.qrLabel} shapeRendering="crispEdges">
      <rect width={qr.size} height={qr.size} fill="#fff" />
      <path d={qr.path} fill="#000" />
    </svg>
  );
}

/**
 * The login's set-up step while two-factor is required for everyone: the QR code and key, the first
 * code, then the recovery codes; the login finishes only with "I saved them". Nothing else is reachable.
 */
export function LoginSetupForm({ next, onStartOver }: LoginSetupFormProps) {
  const [started, setStarted] = useState<Started | null>(null);
  const [codes, setCodes] = useState<readonly string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startWork] = useTransition();
  const router = useRouter();
  const hasBegun = useRef(false);

  useEffect(() => {
    if (hasBegun.current) return;
    hasBegun.current = true;
    startWork(async () => {
      const result = await beginLoginSetupAction();
      if (result.ok) setStarted(result);
      else setError(result.message);
    });
  }, []);

  const confirm = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const code = new FormData(event.currentTarget).get("code");
    startWork(async () => {
      setError(null);
      const result = await confirmLoginSetupAction(code);
      if (result.ok) setCodes(result.recoveryCodes);
      else setError(result.message);
    });
  };
  const finish = () =>
    startWork(async () => {
      const state = await finishLoginSetupAction(next);
      if (state.redirectTo !== undefined) router.replace(state.redirectTo);
      else setError(state.error);
    });
  const startOver = () =>
    startWork(async () => {
      await startOverAction();
      onStartOver();
    });

  if (codes !== null) {
    return (
      <div className="ui-card team-auth-card">
        <h1 className="team-auth-title">{TWO_FACTOR_TEXT.codesTitle}</h1>
        <p className="team-hint">{LOGIN_SETUP_TEXT.codesIntro}</p>
        <ul className="two-factor-codes" aria-label={TWO_FACTOR_TEXT.codesTitle}>
          {codes.map((code) => <li key={code}>{code}</li>)}
        </ul>
        {error === null ? null : <p className="error" role="alert">{error}</p>}
        <Button variant="primary" onClick={finish} isBusy={isPending}>{isPending ? LOGIN_SETUP_TEXT.continuing : LOGIN_SETUP_TEXT.continue}</Button>
      </div>
    );
  }
  return (
    <form className="ui-card team-auth-card login-setup" onSubmit={confirm}>
      <h1 className="team-auth-title">{LOGIN_SETUP_TEXT.title}</h1>
      <p className="team-hint">{LOGIN_SETUP_TEXT.intro}</p>
      {started === null ? null : (
        <div className="login-setup-key">
          <QrCode qr={started.qr} />
          <code>{started.setupKey}</code>
        </div>
      )}
      <Field label={TWO_FACTOR_TEXT.code}>
        <Input name="code" autoComplete="one-time-code" inputMode="numeric" maxLength={7} required disabled={started === null} />
      </Field>
      {error === null ? null : <p className="error" role="alert">{error}</p>}
      <Button type="submit" variant="primary" isBusy={isPending} disabled={started === null}>{TWO_FACTOR_TEXT.turnOn}</Button>
      <button type="button" className="team-auth-link" onClick={startOver} disabled={isPending}>{LOGIN_CODE_TEXT.startOver}</button>
    </form>
  );
}
