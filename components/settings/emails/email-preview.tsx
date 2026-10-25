"use client";

import type { EmailSettings } from "../../../lib/mail/email-settings.ts";
import type { RenderedEmail } from "../../../lib/mail/invite-layout.ts";
import { EMAILS_TEXT } from "./texts.ts";

export interface EmailPreviewProps {
  readonly email: RenderedEmail;
  readonly sender: Pick<EmailSettings, "senderName" | "replyTo">;
  /** INVITE_FROM's address; null while email sending is off. */
  readonly senderAddress: string | null;
  readonly title: string;
  /** One line under the headers, e.g. "With a sample recipient, Ada Lovelace." */
  readonly note?: string;
}

const TEXT = EMAILS_TEXT.template;
const FRAME_HEIGHT = 440;

/** An email as the recipient gets it, rendered by the same code that sends it. Sandboxed: no scripts, no navigation. */
export function EmailPreview({ email, sender, senderAddress, title, note }: EmailPreviewProps) {
  const from = senderAddress === null ? sender.senderName : `${sender.senderName} <${senderAddress}>`;
  return (
    <div className="emails-preview" aria-label={title}>
      <dl className="emails-preview-headers">
        <dt>{TEXT.from}</dt>
        <dd>{from}</dd>
        <dt>{TEXT.replyTo}</dt>
        <dd>{sender.replyTo}</dd>
        <dt>{TEXT.subjectHeader}</dt>
        <dd>{email.subject}</dd>
      </dl>
      {note === undefined ? null : <p className="settings-note">{note}</p>}
      <iframe className="emails-preview-frame" title={title} sandbox="" srcDoc={email.html} height={FRAME_HEIGHT} />
    </div>
  );
}
