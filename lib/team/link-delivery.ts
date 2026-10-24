/**
 * How a setup or reset link reaches the teammate. Email is not set up for the team yet, so the
 * owner gets the link to copy and send privately. The seam for later: a sender built on lib/mail's
 * Mailer emails the same link and answers "email"; the Team page shows the link only for "copy".
 */
import type { TeamMember } from "./schema.ts";
import type { IssuedLink } from "./setup-links.ts";

export type LinkDelivery =
  | { readonly method: "copy"; readonly url: string; readonly expiresAt: string }
  | { readonly method: "email"; readonly to: string; readonly expiresAt: string };

export type LinkSender = (member: TeamMember, link: IssuedLink) => Promise<LinkDelivery>;

export const copyLinkSender: LinkSender = async (_member, link) => ({ method: "copy", url: link.url, expiresAt: link.expiresAt });
