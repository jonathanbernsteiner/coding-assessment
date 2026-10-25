/** One email of a type, in the owner's template, sender name and reply-to: the one path every sender takes. Pure. */
import { COMPANY } from "../assessment.ts";
import { EMAIL_FOOTER } from "./email-defaults.ts";
import type { EmailSettings } from "./email-settings.ts";
import { EMAIL_TYPE_INFO, type EmailType } from "./email-types.ts";
import { type EmailFrame, type RenderedEmail, renderEmail } from "./invite-layout.ts";
import type { MailMessage } from "./mailer.ts";
import type { PlaceholderValues } from "./template.ts";

export const EMAIL_FRAME: EmailFrame = { brand: COMPANY, footer: EMAIL_FOOTER };

/** The subject, HTML and text of one email type for one recipient's values (also the live preview). */
export function renderTypedEmail(type: EmailType, settings: Pick<EmailSettings, "templates">, values: PlaceholderValues): RenderedEmail {
  return renderEmail(settings.templates[type], values, EMAIL_FRAME, EMAIL_TYPE_INFO[type].buttonLabel);
}

/** The message to send: rendered, to one address, with the owner's sender name and reply-to. */
export function typedEmail(type: EmailType, settings: EmailSettings, to: string, values: PlaceholderValues): MailMessage {
  return { to, ...renderTypedEmail(type, settings, values), replyTo: settings.replyTo, fromName: settings.senderName };
}
