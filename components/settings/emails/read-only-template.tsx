import type { EmailTemplate } from "../../../lib/mail/email-types.ts";
import { CalmLine } from "../status-lines.tsx";
import { EMAILS_TEXT } from "./texts.ts";

const TEXT = EMAILS_TEXT.template;

/** A reviewer's view of one email's texts: Subject, Email text and Button as text, no controls. */
export function ReadOnlyTemplate({ template }: { readonly template: EmailTemplate }) {
  const rows = [
    { label: TEXT.subject, value: template.subject },
    { label: TEXT.body, value: template.body },
    { label: TEXT.buttonLabel, value: template.buttonLabel },
  ] as const;
  return (
    <section className="emails-editor" aria-label={EMAILS_TEXT.ownersOnly}>
      <CalmLine>{EMAILS_TEXT.ownersOnly}</CalmLine>
      <dl className="emails-readonly">
        {rows.map((row) => (
          <div key={row.label} className="ui-field">
            <dt className="ui-field-label">{row.label}</dt>
            <dd className="settings-readonly-text">{row.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
