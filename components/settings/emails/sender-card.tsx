"use client";

import Link from "next/link";
import { type FormEvent, useState, useTransition } from "react";
import { saveSenderAction } from "../../../app/r/settings/emails/actions.ts";
import { settingsPath } from "../../../lib/admin/settings.ts";
import { EMAIL_LIMITS, type SenderField, senderFieldProblems, type SenderSettings } from "../../../lib/mail/email-settings-schema.ts";
import { ConfigRow, FixedValue, ReadOnlyValue, SettingsCard } from "../../admin/settings/settings-rows.tsx";
import { Button } from "../../admin/ui/button.tsx";
import { Input } from "../../admin/ui/field.tsx";
import { CalmLine, type SaveStatus, StatusLine } from "../status-lines.tsx";
import { useUnsavedGuard } from "../use-unsaved-guard.ts";
import { EMAILS_TEXT } from "./texts.ts";

export interface SenderCardProps {
  readonly saved: SenderSettings;
  /** Settings > Organisation's candidate contact: every email's reply-to. */
  readonly replyTo: string;
  /** INVITE_FROM's address; null while email sending is off. */
  readonly senderAddress: string | null;
  /** Owners change settings; reviewers see the values as text. */
  readonly canEdit: boolean;
}

const TEXT = EMAILS_TEXT.sender;
const FIELDS: readonly SenderField[] = ["senderName", "footer"];
const isSame = (a: SenderSettings, b: SenderSettings) => FIELDS.every((field) => a[field] === b[field]);
const errorOf = (problems: readonly string[] | undefined) => (problems === undefined ? undefined : problems.join(" "));
const senderOf = ({ senderName, footer }: SenderSettings): SenderSettings => ({ senderName, footer });

/**
 * The Sender section: From (the server's address, fixed, with why), Reply-to (the candidate contact
 * from Organisation, one address for pages and emails), Sender name and the footer under every email,
 * then Save. A reviewer reads the values as text and gets no Save.
 */
export function SenderCard({ saved, replyTo, senderAddress, canEdit }: SenderCardProps) {
  const [values, setValues] = useState<SenderSettings>(saved);
  const [stored, setStored] = useState<SenderSettings>(saved);
  const [status, setStatus] = useState<SaveStatus>(null);
  const [isPending, startSave] = useTransition();
  const problems = senderFieldProblems(values);
  const isDirty = !isSame(values, stored);
  useUnsavedGuard(canEdit && isDirty, EMAILS_TEXT.leaveSender);

  const change = (next: Partial<SenderSettings>) => {
    setValues((current) => ({ ...current, ...next }));
    setStatus(null);
  };
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    startSave(async () => {
      const result = await saveSenderAction(values);
      if (!result.ok) return setStatus({ isOk: false, message: result.message });
      const next = senderOf(result.settings);
      setStored(next);
      setValues(next);
      setStatus({ isOk: true, message: EMAILS_TEXT.saved });
    });
  };

  return (
    <form className="settings-form" onSubmit={save} noValidate aria-label={TEXT.heading}>
      <h2 className="dx-settings-heading">{TEXT.heading}</h2>
      {canEdit ? null : <CalmLine>{EMAILS_TEXT.ownersOnly}</CalmLine>}
      <fieldset className="settings-fieldset" disabled={!canEdit || isPending}>
        <SettingsCard>
          <ConfigRow label={TEXT.from} hint={TEXT.fromHint}>
            <FixedValue label={TEXT.from} value={senderAddress ?? TEXT.fromOff} hint={TEXT.fromHint} />
          </ConfigRow>
          <ConfigRow label={TEXT.replyTo} hint={TEXT.replyToHint}>
            <span className="emails-reply-to">
              <FixedValue label={TEXT.replyTo} value={replyTo} hint={TEXT.replyToHint} />
              <Link className="ui-link" href={settingsPath("organisation")}>{TEXT.replyToChange}</Link>
            </span>
          </ConfigRow>
          <ConfigRow label={TEXT.senderName} hint={TEXT.senderNameHint} error={canEdit ? errorOf(problems.senderName) : undefined}>
            {canEdit ? <Input aria-label={TEXT.senderName} name="senderName" value={values.senderName} maxLength={EMAIL_LIMITS.senderName} onChange={(event) => change({ senderName: event.target.value })} /> : <ReadOnlyValue label={TEXT.senderName} value={values.senderName} />}
          </ConfigRow>
          <ConfigRow label={TEXT.footer} hint={TEXT.footerHint} error={canEdit ? errorOf(problems.footer) : undefined}>
            {canEdit ? <Input aria-label={TEXT.footer} name="footer" value={values.footer} maxLength={EMAIL_LIMITS.footer} onChange={(event) => change({ footer: event.target.value })} /> : <ReadOnlyValue label={TEXT.footer} value={values.footer} />}
          </ConfigRow>
        </SettingsCard>
        {canEdit ? (
          <div className="dx-settings-actions">
            {status === null && isDirty ? <span className="settings-unsaved">{EMAILS_TEXT.unsaved}</span> : <StatusLine status={status} />}
            <Button type="submit" variant="primary" isBusy={isPending} disabled={Object.keys(problems).length > 0 || !isDirty}>{isPending ? EMAILS_TEXT.saving : EMAILS_TEXT.save}</Button>
          </div>
        ) : null}
      </fieldset>
    </form>
  );
}
