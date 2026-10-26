/**
 * How a teammate's link goes out: by email only while sending is really on (Resend), else handed back
 * to copy (lib/team/link-delivery.ts). The local outbox sends nothing, so it hands the link back too
 * (Chrome walkthrough 3, #20: never promise an email that does not go out).
 */
import { COMPANY } from "../../../../lib/assessment.ts";
import { loadEmailSettings } from "../../../../lib/mail/email-settings.ts";
import { readyMailer } from "../../../../lib/mail/create-mailer.ts";
import { type MailSetup, mailSetup } from "../../../../lib/mail/setup.ts";
import { passwordResetEmail, teammateInvitationEmail } from "../../../../lib/mail/teammate-invitation.ts";
import { settingsRepository } from "../../../../lib/server/settings-access.ts";
import { copyLinkSender, emailLinkSender, type LinkSender } from "../../../../lib/team/link-delivery.ts";
import { type Actor, ROLE_LABELS } from "../../../../lib/team/schema.ts";

const isSending = (mail: MailSetup): mail is Extract<MailSetup, { readonly backend: "resend" }> => mail.isReady && mail.backend === "resend";

export const isTeamMailReady = (): boolean => isSending(mailSetup());

/** Who the email says added or reset them: the owner's name, or the company for the shared login. */
export const senderNameOf = (actor: Actor): string => (actor.kind === "member" ? actor.member.name : COMPANY);

/** The invitation sender: emails when set up, else the copy fallback. */
export async function invitationSender(actor: Actor, wantsEmail: boolean): Promise<LinkSender> {
  const mail = mailSetup();
  if (!wantsEmail || !isSending(mail)) return copyLinkSender;
  const settings = await loadEmailSettings(settingsRepository());
  const mailer = readyMailer(mail);
  return emailLinkSender(mailer, (member, link) => teammateInvitationEmail({ to: member.email, name: member.name, inviter: senderNameOf(actor), role: ROLE_LABELS[member.role], link: link.url }, settings));
}

/** The reset sender: emails the password link when set up, else the copy fallback. */
export async function resetSender(actor: Actor, wantsEmail: boolean): Promise<LinkSender> {
  const mail = mailSetup();
  if (!wantsEmail || !isSending(mail)) return copyLinkSender;
  const settings = await loadEmailSettings(settingsRepository());
  const mailer = readyMailer(mail);
  return emailLinkSender(mailer, (member, link) => passwordResetEmail({ to: member.email, name: member.name, inviter: senderNameOf(actor), link: link.url }, settings));
}
