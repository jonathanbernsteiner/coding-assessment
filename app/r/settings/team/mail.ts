/** How a teammate's link goes out: through Resend when email is set up, else handed back to copy (lib/team/link-delivery.ts). */
import { COMPANY } from "../../../../lib/assessment.ts";
import { loadEmailSettings } from "../../../../lib/mail/email-settings.ts";
import { createResendMailer } from "../../../../lib/mail/resend.ts";
import { mailSetup } from "../../../../lib/mail/setup.ts";
import { passwordResetEmail, teammateInvitationEmail } from "../../../../lib/mail/teammate-invitation.ts";
import { settingsRepository } from "../../../../lib/server/settings-access.ts";
import { copyLinkSender, emailLinkSender, type LinkSender } from "../../../../lib/team/link-delivery.ts";
import { type Actor, ROLE_LABELS } from "../../../../lib/team/schema.ts";

export const isTeamMailReady = (): boolean => mailSetup().isReady;

/** Who the email says added or reset them: the owner's name, or the company for the shared login. */
export const senderNameOf = (actor: Actor): string => (actor.kind === "member" ? actor.member.name : COMPANY);

/** The invitation sender: emails when set up, else the copy fallback. */
export async function invitationSender(actor: Actor, wantsEmail: boolean): Promise<LinkSender> {
  const mail = mailSetup();
  if (!wantsEmail || !mail.isReady) return copyLinkSender;
  const settings = await loadEmailSettings(settingsRepository());
  const mailer = createResendMailer({ apiKey: mail.apiKey, from: mail.from });
  return emailLinkSender(mailer, (member, link) =>
    teammateInvitationEmail({ to: member.email, name: member.name, inviter: senderNameOf(actor), role: ROLE_LABELS[member.role], link: link.url, replyTo: settings.replyTo, fromName: settings.senderName }),
  );
}

/** The reset sender: emails the password link when set up, else the copy fallback. */
export async function resetSender(actor: Actor, wantsEmail: boolean): Promise<LinkSender> {
  const mail = mailSetup();
  if (!wantsEmail || !mail.isReady) return copyLinkSender;
  const settings = await loadEmailSettings(settingsRepository());
  const mailer = createResendMailer({ apiKey: mail.apiKey, from: mail.from });
  return emailLinkSender(mailer, (member, link) => passwordResetEmail({ to: member.email, name: member.name, sender: senderNameOf(actor), link: link.url, replyTo: settings.replyTo, fromName: settings.senderName }));
}
