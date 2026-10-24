import type { Mailer } from "./mailer.ts";
import { createOutboxMailer } from "./outbox-mailer.ts";
import { createResendMailer } from "./resend.ts";
import type { MailSetup } from "./setup.ts";

/** The mailer the setup names: Resend when the keys are set, the local outbox folder in dev, none otherwise. */
export function createMailer(mail: MailSetup): Mailer | null {
  if (!mail.isReady) return null;
  return mail.backend === "outbox" ? createOutboxMailer(mail.dir) : createResendMailer({ apiKey: mail.apiKey, from: mail.from });
}
