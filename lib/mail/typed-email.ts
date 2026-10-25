/** The one path every sender takes. Pure. */
import type { EmailOrganisation, EmailSettings } from "./email-settings.ts";
import type { EmailType } from "./email-types.ts";
import { appOriginOf, type EmailFrame, type RenderedEmail, renderEmail } from "./invite-layout.ts";
import type { MailMessage } from "./mailer.ts";
import { fill, type PlaceholderValues } from "./template.ts";

/** {{company}} and {{contactEmail}} from Settings > Organisation, under the recipient's own values. */
export function valuesWithOrganisation(organisation: EmailOrganisation, values: PlaceholderValues): PlaceholderValues {
  return { company: organisation.companyName, contactEmail: organisation.contactEmail, ...values };
}

export interface RenderOptions {
  /**
   * Where the logo and the font come from. Left out: the email's own link's address (what a mail app
   * needs). "": paths on this site, for a preview shown inside the app, whatever host the browser used.
   */
  readonly assetOrigin?: string;
}

/** The frame of every email: the logo at the email's own link's address, the company, the footer filled in. */
export function emailFrameOf(settings: Pick<EmailSettings, "footer" | "organisation">, values: PlaceholderValues, options: RenderOptions = {}): EmailFrame {
  return { brand: settings.organisation.companyName, footer: fill(settings.footer, valuesWithOrganisation(settings.organisation, {})), origin: options.assetOrigin ?? appOriginOf(values.link) };
}

/** The subject, HTML and text of one email type for one recipient's values (also the live preview). */
export function renderTypedEmail(type: EmailType, settings: Pick<EmailSettings, "templates" | "footer" | "organisation">, values: PlaceholderValues, options: RenderOptions = {}): RenderedEmail {
  return renderEmail(settings.templates[type], valuesWithOrganisation(settings.organisation, values), emailFrameOf(settings, values, options));
}

/** For a preview inside the app: the logo and the font from this site's own paths. */
export const IN_APP_PREVIEW: RenderOptions = { assetOrigin: "" };

/** The message to send. */
export function typedEmail(type: EmailType, settings: EmailSettings, to: string, values: PlaceholderValues): MailMessage {
  return { to, ...renderTypedEmail(type, settings, values), replyTo: settings.replyTo, fromName: settings.senderName };
}
