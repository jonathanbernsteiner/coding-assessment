/**
 * "Send a test to me" on Settings > Emails: the template as it is on screen, with the sample
 * values, to the logged-in owner. When nothing can go out (sending off, no address, a failed send)
 * the rendered email comes back with the reason, so the page can show it instead.
 */
import { logError } from "../log.ts";
import type { EmailSettings } from "./email-settings.ts";
import type { EmailTemplate, EmailType } from "./email-types.ts";
import type { RenderedEmail } from "./invite-layout.ts";
import type { Mailer } from "./mailer.ts";
import type { MailStatus } from "./mail-status.ts";
import type { PlaceholderValues } from "./template.ts";
import { IN_APP_PREVIEW, renderTypedEmail } from "./typed-email.ts";

export const TEST_EMAIL_MESSAGES = {
  mailOff: "Email sending is not set up yet, so nothing went out. This is how it would look.",
  noAddress: "You are logged in with the shared password, which has no email address, so nothing went out. This is how it would look.",
  sendFailed: "The email could not be sent. The server log has the details. This is how it would look.",
} as const;

export type TestEmailOutcome =
  | { readonly outcome: "sent"; readonly to: string }
  | { readonly outcome: "not-sent"; readonly reason: string; readonly email: RenderedEmail };

export interface TestEmailInput {
  readonly type: EmailType;
  /** The template as shown on the page, already validated. */
  readonly template: EmailTemplate;
  readonly sample: PlaceholderValues;
  readonly settings: EmailSettings;
  /** The logged-in member's address; null for the shared password. */
  readonly to: string | null;
}

export interface TestEmailDeps {
  readonly mailer: Mailer | null;
  readonly status: MailStatus;
}

/** Sends the test, or explains why not. Never throws. */
export async function sendTestEmail(deps: TestEmailDeps, input: TestEmailInput): Promise<TestEmailOutcome> {
  const settings: EmailSettings = { ...input.settings, templates: { ...input.settings.templates, [input.type]: input.template } };
  const email = renderTypedEmail(input.type, settings, input.sample);
  // Shown in the app instead of sent: the logo and the font from this site's paths.
  const shown = renderTypedEmail(input.type, settings, input.sample, IN_APP_PREVIEW);
  if (deps.mailer === null || deps.status.kind === "off") return { outcome: "not-sent", reason: TEST_EMAIL_MESSAGES.mailOff, email: shown };
  if (input.to === null) return { outcome: "not-sent", reason: TEST_EMAIL_MESSAGES.noAddress, email: shown };
  try {
    await deps.mailer.send({ to: input.to, ...email, replyTo: settings.replyTo, fromName: settings.senderName });
    return { outcome: "sent", to: input.to };
  } catch (error: unknown) {
    logError(`Send the ${input.type} test email`, error);
    return { outcome: "not-sent", reason: TEST_EMAIL_MESSAGES.sendFailed, email: shown };
  }
}
