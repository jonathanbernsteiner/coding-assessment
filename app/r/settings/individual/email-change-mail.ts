/** How the login email change's two emails go out: the app's mailer, with the sender name and reply-to of Settings > Emails. */
import { loadConfig } from "../../../../lib/config.ts";
import { readyMailer } from "../../../../lib/mail/create-mailer.ts";
import { loadEmailSettings } from "../../../../lib/mail/email-settings.ts";
import { mailSetup } from "../../../../lib/mail/setup.ts";
import { settingsRepository } from "../../../../lib/server/settings-access.ts";
import { trustedRequestOrigin } from "../../../../lib/server/request-origin.ts";
import type { EmailChangeMail } from "../../../../lib/team/email-change.ts";

export async function emailChangeMail(): Promise<EmailChangeMail> {
  const mail = mailSetup();
  const origin = await trustedRequestOrigin(loadConfig().appBaseUrl);
  const settings = await loadEmailSettings(settingsRepository());
  if (!mail.isReady) return { isMailReady: false, origin, look: settings, send: async () => undefined };
  const mailer = readyMailer(mail);
  return {
    isMailReady: true,
    origin,
    look: settings,
    send: async (message) => {
      await mailer.send({ ...message, replyTo: settings.replyTo, fromName: settings.senderName });
    },
  };
}
