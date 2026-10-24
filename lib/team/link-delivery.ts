/**
 * How a setup or reset link reaches the teammate. With email set up (RESEND_API_KEY and
 * INVITE_FROM) a sender built on lib/mail's Mailer emails the link and answers "email"; otherwise,
 * or when sending fails, the owner gets the link to copy and send privately ("copy").
 */
import { logError } from "../log.ts";
import type { Mailer, MailMessage } from "../mail/mailer.ts";
import { TEAM_MESSAGES } from "./errors.ts";
import type { TeamMember } from "./schema.ts";
import type { IssuedLink } from "./setup-links.ts";

export type LinkDelivery =
  | { readonly method: "copy"; readonly url: string; readonly expiresAt: string; readonly problem?: string }
  | { readonly method: "email"; readonly to: string; readonly expiresAt: string };

export type LinkSender = (member: TeamMember, link: IssuedLink) => Promise<LinkDelivery>;

/** The email that carries one member's link: the teammate invitation or the password reset (lib/mail/teammate-invitation.ts). */
export type LinkEmail = (member: TeamMember, link: IssuedLink) => MailMessage;

export const copyLinkSender: LinkSender = async (_member, link) => ({ method: "copy", url: link.url, expiresAt: link.expiresAt });

/** Emails the link; a failed send is logged and the link is handed back to copy, so the teammate is never left without one. */
export function emailLinkSender(mailer: Mailer, email: LinkEmail): LinkSender {
  return async (member, link) => {
    try {
      await mailer.send(email(member, link));
      return { method: "email", to: member.email, expiresAt: link.expiresAt };
    } catch (error: unknown) {
      logError(`Email the ${link.purpose} link to ${member.email}`, error);
      return { method: "copy", url: link.url, expiresAt: link.expiresAt, problem: TEAM_MESSAGES.mailFailed };
    }
  };
}
