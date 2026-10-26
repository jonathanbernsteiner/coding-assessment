/** How a login code goes out: the app's mailer, with the sender name, reply-to and frame of Settings > Emails. Not a server action. */
import { readyMailer } from "../../../lib/mail/create-mailer.ts";
import { loadEmailSettings } from "../../../lib/mail/email-settings.ts";
import { mailSetup } from "../../../lib/mail/setup.ts";
import { settingsRepository } from "../../../lib/server/settings-access.ts";
import type { EmailCodeMail } from "../../../lib/team/email-codes.ts";

export async function loginEmailMail(): Promise<EmailCodeMail> {
  const mail = mailSetup();
  const settings = await loadEmailSettings(settingsRepository());
  if (!mail.isReady) return { isMailReady: false, look: settings, send: async () => undefined };
  const mailer = readyMailer(mail);
  return { isMailReady: true, look: settings, send: async (message) => void (await mailer.send({ ...message, replyTo: settings.replyTo, fromName: settings.senderName })) };
}
