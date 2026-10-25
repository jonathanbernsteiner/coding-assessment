"use client";

import { type FormEvent, useState, useTransition } from "react";
import { saveSenderAction } from "../../../app/r/settings/emails/actions.ts";
import { EMAIL_LIMITS, type SenderField, senderFieldProblems, type SenderSettings } from "../../../lib/mail/email-settings-schema.ts";
import { ConfigRow, SettingsCard } from "../../admin/settings/settings-rows.tsx";
import { Button } from "../../admin/ui/button.tsx";
import { Input } from "../../admin/ui/field.tsx";
import { CalmLine, type SaveStatus, StatusLine } from "../status-lines.tsx";
import { EMAILS_TEXT } from "./texts.ts";

export interface SenderCardProps {
  readonly saved: SenderSettings;
  /** INVITE_FROM's address; null while email sending is off. */
  readonly senderAddress: string | null;
  /** Owners change settings; reviewers see them. */
  readonly canEdit: boolean;
}

const TEXT = EMAILS_TEXT.sender;
const FIELDS: readonly SenderField[] = ["senderName", "replyTo"];
const isSame = (a: SenderSettings, b: SenderSettings) => FIELDS.every((field) => a[field] === b[field]);
const errorOf = (problems: readonly string[] | undefined) => (problems === undefined ? null : <span className="settings-problem">{problems.join(" ")}</span>);

/** The Sender card: the name before the address and the reply-to, with Save and its saving / saved / error line. */
export function SenderCard({ saved, senderAddress, canEdit }: SenderCardProps) {
  const [values, setValues] = useState<SenderSettings>(saved);
  const [stored, setStored] = useState<SenderSettings>(saved);
  const [status, setStatus] = useState<SaveStatus>(null);
  const [isPending, startSave] = useTransition();
  const problems = senderFieldProblems(values);
  const isDirty = !isSame(values, stored);

  const change = (next: Partial<SenderSettings>) => {
    setValues((current) => ({ ...current, ...next }));
    setStatus(null);
  };
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    startSave(async () => {
      const result = await saveSenderAction(values);
      if (!result.ok) return setStatus({ isOk: false, message: result.message });
      const next = { senderName: result.settings.senderName, replyTo: result.settings.replyTo };
      setStored(next);
      setValues(next);
      setStatus({ isOk: true, message: EMAILS_TEXT.saved });
    });
  };

  return (
    <form className="settings-form" onSubmit={save} noValidate aria-label={TEXT.heading}>
      <h2 className="dx-settings-heading">{TEXT.heading}</h2>
      {canEdit ? null : <CalmLine>{EMAILS_TEXT.ownersOnly}</CalmLine>}
      <fieldset className="settings-fieldset" disabled={!canEdit}>
        <SettingsCard>
          <ConfigRow label={TEXT.senderName} hint={senderAddress === null ? TEXT.senderNameHint : TEXT.senderAddress(senderAddress)}>
            {errorOf(problems.senderName)}
            <Input aria-label={TEXT.senderName} name="senderName" value={values.senderName} maxLength={EMAIL_LIMITS.senderName} onChange={(event) => change({ senderName: event.target.value })} />
          </ConfigRow>
          <ConfigRow label={TEXT.replyTo} hint={TEXT.replyToHint}>
            {errorOf(problems.replyTo)}
            <Input aria-label={TEXT.replyTo} name="replyTo" type="email" value={values.replyTo} onChange={(event) => change({ replyTo: event.target.value })} />
          </ConfigRow>
        </SettingsCard>
        <div className="dx-settings-actions">
          {status === null && isDirty ? <span className="settings-unsaved">{EMAILS_TEXT.unsaved}</span> : <StatusLine status={status} />}
          <Button type="submit" variant="primary" isBusy={isPending} disabled={Object.keys(problems).length > 0 || !isDirty}>{isPending ? EMAILS_TEXT.saving : EMAILS_TEXT.save}</Button>
        </div>
      </fieldset>
    </form>
  );
}
