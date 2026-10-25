"use client";

import { type FormEvent, useRef, useState, useTransition } from "react";
import { saveTemplateAction } from "../../../app/r/settings/emails/actions.ts";
import type { EmailSettings } from "../../../lib/mail/email-settings.ts";
import { EMAIL_LIMITS, type TemplateField, templateFieldProblems } from "../../../lib/mail/email-settings-schema.ts";
import type { EmailTemplate, EmailType, EmailTypeInfo } from "../../../lib/mail/email-types.ts";
import { type Placeholder, type PlaceholderValues, placeholderTag } from "../../../lib/mail/template.ts";
import { IN_APP_PREVIEW, renderTypedEmail } from "../../../lib/mail/typed-email.ts";
import { Button } from "../../admin/ui/button.tsx";
import { Card } from "../../admin/ui/card.tsx";
import { Field, Input } from "../../admin/ui/field.tsx";
import { ReadOnlyTemplate } from "./read-only-template.tsx";
import { type SaveStatus, StatusLine } from "../status-lines.tsx";
import { useUnsavedGuard } from "../use-unsaved-guard.ts";
import { EmailPreview } from "./email-preview.tsx";
import { GrowTextarea } from "./grow-textarea.tsx";
import { PlaceholderChips } from "./placeholder-chips.tsx";
import { TestSend } from "./test-send.tsx";
import { EMAILS_TEXT } from "./texts.ts";

export interface TemplateEditorProps {
  readonly type: EmailType;
  readonly info: EmailTypeInfo;
  /** The saved settings: this type's texts, the sender, the footer and the organisation's name and contact. */
  readonly settings: EmailSettings;
  /** What Reset to default brings back. */
  readonly defaults: EmailTemplate;
  readonly sample: PlaceholderValues;
  readonly sampleName: string;
  readonly senderAddress: string | null;
  readonly canEdit: boolean;
}

const TEXT = EMAILS_TEXT.template;
const FIELDS: readonly TemplateField[] = ["subject", "body", "buttonLabel"];
/** The fields a placeholder chip can go into. */
type PlaceholderField = "subject" | "body";
const isSame = (a: EmailTemplate, b: EmailTemplate) => FIELDS.every((field) => a[field] === b[field]);
const errorOf = (problems: readonly string[] | undefined) => (problems === undefined ? null : problems.join(" "));

type Editable = HTMLInputElement | HTMLTextAreaElement;

/** Puts `text` at the control's cursor (or the end) and returns the new value and where the cursor lands. */
function inserted(control: Editable | null, value: string, text: string): { readonly value: string; readonly cursor: number } {
  const start = control?.selectionStart ?? value.length;
  const end = control?.selectionEnd ?? value.length;
  return { value: `${value.slice(0, start)}${text}${value.slice(end)}`, cursor: start + text.length };
}

/**
 * One email type's editor: every visible text (Subject, the growing Email text with the placeholder
 * chips, the Button label), Reset to default and Save, "Send a test to me", and beside it the live
 * preview rendered by the same code that sends (Sender and footer from the Emails page).
 */
export function TemplateEditor({ type, info, settings, defaults, sample, sampleName, senderAddress, canEdit }: TemplateEditorProps) {
  const saved = settings.templates[type];
  const [values, setValues] = useState<EmailTemplate>(saved);
  const [stored, setStored] = useState<EmailTemplate>(saved);
  const [status, setStatus] = useState<SaveStatus>(null);
  const [isPending, startSave] = useTransition();
  const subjectRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const focusedRef = useRef<PlaceholderField>("body");
  const problems = templateFieldProblems(type, values);
  const hasProblems = Object.keys(problems).length > 0;
  const isDirty = !isSame(values, stored);
  useUnsavedGuard(canEdit && isDirty, EMAILS_TEXT.leave);
  const email = renderTypedEmail(type, { ...settings, templates: { ...settings.templates, [type]: values } }, sample, IN_APP_PREVIEW);

  const change = (next: Partial<EmailTemplate>) => {
    setValues((current) => ({ ...current, ...next }));
    setStatus(null);
  };
  const insert = (placeholder: Placeholder) => {
    const field = focusedRef.current;
    const control: Editable | null = field === "subject" ? subjectRef.current : bodyRef.current;
    const next = inserted(control, values[field], placeholderTag(placeholder));
    change({ [field]: next.value });
    requestAnimationFrame(() => {
      control?.focus();
      control?.setSelectionRange(next.cursor, next.cursor);
    });
  };
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    startSave(async () => {
      const result = await saveTemplateAction(type, values);
      if (!result.ok) return setStatus({ isOk: false, message: result.message });
      setStored(result.settings.templates[type]);
      setValues(result.settings.templates[type]);
      setStatus({ isOk: true, message: EMAILS_TEXT.saved });
    });
  };

  return (
    <div className="emails-editor-page">
      <div className="settings-title-row">
        <div>
          <h1 className="dx-settings-title">{info.label}</h1>
          <p className="settings-intro">{info.when}</p>
        </div>
        {canEdit ? <TestSend type={type} label={info.label} draft={values} sender={settings} senderAddress={senderAddress} isDisabled={hasProblems || isPending} /> : null}
      </div>
      <div className="emails-split">
        {canEdit ? null : <ReadOnlyTemplate template={values} />}
        {canEdit ? <form className="emails-editor" onSubmit={save} noValidate aria-label={TEXT.editorLabel(info.label)}>
          <fieldset className="settings-fieldset" disabled={!canEdit}>
            <Field label={TEXT.subject} error={errorOf(problems.subject)}>
              <Input ref={subjectRef} name="subject" value={values.subject} maxLength={EMAIL_LIMITS.subject} onFocus={() => (focusedRef.current = "subject")} onChange={(event) => change({ subject: event.target.value })} />
            </Field>
            <Field label={TEXT.body} hint={TEXT.bodyHint} error={errorOf(problems.body)}>
              <GrowTextarea ref={bodyRef} name="body" value={values.body} maxLength={EMAIL_LIMITS.body} onFocus={() => (focusedRef.current = "body")} onChange={(event) => change({ body: event.target.value })} />
            </Field>
            <PlaceholderChips placeholders={info.placeholders} onInsert={insert} />
            <Field label={TEXT.buttonLabel} hint={TEXT.buttonLabelHint} error={errorOf(problems.buttonLabel)}>
              <Input name="buttonLabel" value={values.buttonLabel} maxLength={EMAIL_LIMITS.buttonLabel} onChange={(event) => change({ buttonLabel: event.target.value })} />
            </Field>
            <div className="dx-settings-actions emails-actions">
              {status === null && isDirty ? <span className="settings-unsaved">{EMAILS_TEXT.unsaved}</span> : <StatusLine status={status} />}
              <Button variant="ghost" disabled={isPending || isSame(values, defaults)} onClick={() => change(defaults)}>{TEXT.reset}</Button>
              <Button type="submit" variant="primary" isBusy={isPending} disabled={hasProblems || !isDirty}>{isPending ? EMAILS_TEXT.saving : EMAILS_TEXT.save}</Button>
            </div>
          </fieldset>
        </form> : null}
        <Card title={TEXT.preview} className="emails-preview-card" label={TEXT.previewTitle(info.label)}>
          <EmailPreview email={email} sender={settings} senderAddress={senderAddress} title={TEXT.previewTitle(info.label)} note={TEXT.previewNote(sampleName)} />
        </Card>
      </div>
    </div>
  );
}
