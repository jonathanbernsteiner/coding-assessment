/** How Forgot password's link goes out: the "Password reset" template (Settings > Emails), through the app's mailer. */
import { loadEmailSettings } from "../../../../lib/mail/email-settings.ts";
import { readyMailer } from "../../../../lib/mail/create-mailer.ts";
import { mailSetup } from "../../../../lib/mail/setup.ts";
import { passwordResetEmail } from "../../../../lib/mail/teammate-invitation.ts";
import { settingsRepository } from "../../../../lib/server/settings-access.ts";
import type { ResetDelivery } from "../../../../lib/team/forgot-password.ts";
import { SELF_RESET_LINK_HOURS } from "../../../../lib/team/policy.ts";
import { FORGOT_TEXT } from "../../../../components/team/security-texts.ts";

export async function selfResetSender(): Promise<Pick<ResetDelivery, "isMailReady" | "send">> {
  const mail = mailSetup();
  if (!mail.isReady) return { isMailReady: false, send: async () => undefined };
  const mailer = readyMailer(mail);
  return {
    isMailReady: true,
    send: async (member, link) => {
      const settings = await loadEmailSettings(settingsRepository());
      await mailer.send(passwordResetEmail({ to: member.email, name: member.name, inviter: FORGOT_TEXT.emailInviter, link: link.url, linkHours: SELF_RESET_LINK_HOURS }, settings));
    },
  };
}
