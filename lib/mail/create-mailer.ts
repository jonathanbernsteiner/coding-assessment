import type { Mailer } from "./mailer.ts";
import { createOutboxMailer } from "./outbox-mailer.ts";
import { createResendMailer } from "./resend.ts";
import type { MailSetup } from "./setup.ts";

type ReadyMail = Extract<MailSetup, { isReady: true }>;

/** The mailer a ready setup names: Resend when the keys are set, the local outbox folder in dev. */
export function readyMailer(mail: ReadyMail): Mailer {
  return mail.backend === "outbox" ? createOutboxMailer(mail.dir) : createResendMailer({ apiKey: mail.apiKey, from: mail.from });
}

/** The mailer the setup names, or null while sending is not set up. */
export function createMailer(mail: MailSetup): Mailer | null {
  return mail.isReady ? readyMailer(mail) : null;
}
