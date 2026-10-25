"use client";

import { type FormEvent, useEffect, useRef, useState, useTransition } from "react";
import { beginTwoFactorAction, confirmTwoFactorAction, type EnrolmentResult } from "../../app/r/settings/individual/two-factor-actions.ts";
import { useCopy } from "../use-copy.ts";
import { Button } from "../admin/ui/button.tsx";
import { DialogFooter } from "../admin/ui/dialog.tsx";
import { Field, Input } from "../admin/ui/field.tsx";
import { TWO_FACTOR_TEXT as TEXT } from "../team/security-texts.ts";

type Enrolment = Extract<EnrolmentResult, { ok: true }>;

interface TwoFactorSetupProps {
  /** Turned on: the recovery codes to show next. */
  readonly onEnabled: (codes: readonly string[]) => void;
  readonly onCancel: () => void;
}

/** The QR code, drawn as one SVG path from the server's matrix. */
function QrCode({ qr }: { readonly qr: Enrolment["qr"] }) {
  return (
    <svg className="two-factor-qr" viewBox={`0 0 ${qr.size} ${qr.size}`} role="img" aria-label={TEXT.qrLabel} shapeRendering="crispEdges">
      <rect width={qr.size} height={qr.size} fill="#fff" />
      <path d={qr.path} fill="#000" />
    </svg>
  );
}

function SetupKey({ setupKey }: { readonly setupKey: string }) {
  const { state, copy } = useCopy(setupKey.replaceAll(" ", ""));
  return (
    <div className="two-factor-key">
      <span className="ui-field-label">{TEXT.setupKey}</span>
      <code>{setupKey}</code>
      <Button size="sm" onClick={copy}>{state === "copied" ? TEXT.copied : TEXT.copyKey}</Button>
    </div>
  );
}

/** Set up two-factor: a new key as a QR code and as text, then the first code from the app turns it on. */
export function TwoFactorSetup({ onEnabled, onCancel }: TwoFactorSetupProps) {
  const [enrolment, setEnrolment] = useState<Enrolment | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startWork] = useTransition();

  // One key per opened dialog: a second begin would replace the key the QR code shows (React runs effects twice in dev).
  const hasBegun = useRef(false);
  useEffect(() => {
    if (hasBegun.current) return;
    hasBegun.current = true;
    startWork(async () => {
      const result = await beginTwoFactorAction();
      if (result.ok) setEnrolment(result);
      else setError(result.message);
    });
  }, []);

  const confirm = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const code = data.get("code");
    startWork(async () => {
      setError(null);
      const result = await confirmTwoFactorAction(typeof code === "string" ? code.replace(/\s/g, "") : "", data.get("password"));
      if (result.ok) onEnabled(result.recoveryCodes);
      else setError(result.message);
    });
  };

  return (
    <form className="team-form" onSubmit={confirm}>
      {enrolment === null ? (
        <p role="status">{isPending ? TEXT.starting : null}</p>
      ) : (
        <div className="two-factor-setup">
          <QrCode qr={enrolment.qr} />
          <SetupKey setupKey={enrolment.setupKey} />
        </div>
      )}
      <Field label={TEXT.password}>
        <Input name="password" type="password" autoComplete="current-password" required disabled={enrolment === null} />
      </Field>
      <Field label={TEXT.code}>
        <Input name="code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9 ]{6,7}" maxLength={7} required disabled={enrolment === null} />
      </Field>
      {error === null ? null : <p className="error" role="alert">{error}</p>}
      <DialogFooter>
        <Button variant="ghost" onClick={onCancel}>{TEXT.cancel}</Button>
        <Button type="submit" variant="primary" isBusy={isPending && enrolment !== null} disabled={enrolment === null}>{isPending && enrolment !== null ? TEXT.turningOn : TEXT.turnOn}</Button>
      </DialogFooter>
    </form>
  );
}
