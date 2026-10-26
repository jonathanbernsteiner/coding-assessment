/**
 * Changing the login email. Whoever holds the login email can reset the password,
 * so a change needs the current password and ends every other login. With email sending on it only
 * happens once the new address confirms it by link (24 hours, once), and the old address is told at
 * the moment it is asked for; with sending off it happens at once.
 */
import type { EmailSettings } from "../mail/email-settings.ts";
import { emailFrameOf, valuesWithOrganisation } from "../mail/typed-email.ts";
import { renderEmail } from "../mail/invite-layout.ts";
import type { MailMessage } from "../mail/mailer.ts";
import { firstNameOf } from "../dashboard/cards.ts";
import type { TeamDeps } from "./deps.ts";
import { TEAM_MESSAGES, TeamError } from "./errors.ts";
import { EMAIL_CHANGE_LINK_HOURS } from "./policy.ts";
import { confirmPassword } from "./reauth.ts";
import type { Actor, TeamMember } from "./schema.ts";
import { startSession } from "./session.ts";
import { hashToken, isSecretToken, newSecretToken } from "./tokens.ts";
import { endLogins } from "./two-factor.ts";
import { EMAIL_CHANGE_PATH } from "./auth-paths.ts";

const HOUR_MS = 3_600_000;
export const EMAIL_CHANGE_LINK_MS = EMAIL_CHANGE_LINK_HOURS * HOUR_MS;
const CONFIRM_BUTTON = "Confirm new email";

/** What the frame of the emails needs from Settings > Emails and Organisation: the company and the footer. */
export type EmailLook = Pick<EmailSettings, "footer" | "organisation">;

export interface EmailChangeMail {
  /** Sending is on (Resend or the local outbox). */
  readonly isMailReady: boolean;
  /** Where the confirmation link points. */
  readonly origin: string;
  readonly look: EmailLook;
  /** Adds the sender name and reply-to of Settings > Emails, and sends. */
  readonly send: (message: SecurityEmail) => Promise<void>;
}

/** One of the two emails, before the sender's settings are added. */
export type SecurityEmail = Omit<MailMessage, "replyTo" | "fromName">;

export type EmailChangeOutcome =
  /** Changed at once (sending off): this login goes on with a fresh session, every other one ended. */
  | { readonly kind: "changed"; readonly member: TeamMember; readonly cookie: string }
  /** Waiting for the new address to confirm; nothing changed yet. */
  | { readonly kind: "pending"; readonly newEmail: string };

const confirmUrl = (origin: string, token: string) => `${origin}${EMAIL_CHANGE_PATH}/${token}`;

/** The two security emails: fixed text in the frame every email has (company, logo, footer), not editable on the Emails page. */
function confirmEmailMessage(member: TeamMember, newEmail: string, link: string, look: EmailLook): SecurityEmail {
  const body = [`Hi {{firstName}},`, `Confirm that ${newEmail} is the email you log in to {{company}}'s assessment reviews with.`, "{{link}}", `The link works for ${EMAIL_CHANGE_LINK_HOURS} hours, once. Until you use it, you keep logging in with ${member.email}. If you did not ask for this, ignore this email.`].join("\n\n");
  const values = { firstName: firstNameOf(member.name), link };
  return { to: newEmail, ...renderEmail({ subject: "[{{company}}] Confirm your new login email", body, buttonLabel: CONFIRM_BUTTON }, valuesWithOrganisation(look.organisation, values), emailFrameOf(look, values)) };
}

function oldAddressNotice(member: TeamMember, newEmail: string, look: EmailLook): SecurityEmail {
  const body = [`Hi {{firstName}},`, `Someone logged in as you asked to change the email you log in with from ${member.email} to ${newEmail}. It changes once the new address confirms it.`, "If this was not you, change your password now and tell an owner of your team: changing the password cancels the request."].join("\n\n");
  const values = { firstName: firstNameOf(member.name) };
  return { to: member.email, ...renderEmail({ subject: "[{{company}}] Your login email is being changed", body, buttonLabel: CONFIRM_BUTTON }, valuesWithOrganisation(look.organisation, values), emailFrameOf(look, values)) };
}

async function requireFreeEmail(deps: TeamDeps, email: string): Promise<void> {
  if ((await deps.store.members.findByEmail(email)) !== null) throw new TeamError(TEAM_MESSAGES.duplicate(email));
}

/** A new login email for the signed-in member, after the current password. */
export async function requestEmailChange(deps: TeamDeps, actor: Actor, request: { readonly newEmail: string; readonly currentPassword: string | undefined; readonly address: string }, mail: EmailChangeMail): Promise<EmailChangeOutcome> {
  if (actor.kind !== "member") throw new TeamError(TEAM_MESSAGES.ownLoginOnly);
  const { member } = actor;
  if (request.currentPassword === undefined || request.currentPassword === "") throw new TeamError(TEAM_MESSAGES.emailNeedsPassword);
  await confirmPassword(deps, member, request.currentPassword, request.address);
  await requireFreeEmail(deps, request.newEmail);
  if (!mail.isMailReady) return changeNow(deps, member, request.newEmail);
  const token = newSecretToken();
  const now = deps.now();
  await deps.store.emailChanges.replace({ tokenHash: hashToken(token), memberId: member.id, newEmail: request.newEmail, createdAt: now.toISOString(), expiresAt: new Date(now.getTime() + EMAIL_CHANGE_LINK_MS).toISOString() });
  await mail.send(confirmEmailMessage(member, request.newEmail, confirmUrl(mail.origin, token), mail.look));
  await mail.send(oldAddressNotice(member, request.newEmail, mail.look));
  return { kind: "pending", newEmail: request.newEmail };
}

async function changeNow(deps: TeamDeps, member: TeamMember, newEmail: string): Promise<EmailChangeOutcome> {
  if (!(await deps.store.members.update(member.id, { email: newEmail }))) throw new TeamError(TEAM_MESSAGES.notFound);
  await endLogins(deps, member.id);
  const changed: TeamMember = { ...member, email: newEmail };
  return { kind: "changed", member: changed, cookie: await startSession(deps, changed) };
}

/** What the confirmation page shows before anything changes (opening the link changes nothing: mail scanners open links). */
export async function openEmailChange(deps: TeamDeps, token: string): Promise<{ readonly newEmail: string } | null> {
  if (!isSecretToken(token)) return null;
  const change = await deps.store.emailChanges.find(hashToken(token));
  return change === null || new Date(change.expiresAt) <= deps.now() ? null : { newEmail: change.newEmail };
}

/** "Confirm new email": the change happens, and every login of the member ends (they log in with the new email). Null when the link no longer works. */
export async function confirmEmailChange(deps: TeamDeps, token: string): Promise<TeamMember | null> {
  if (!isSecretToken(token)) return null;
  const change = await deps.store.emailChanges.consume(hashToken(token), deps.now());
  if (change === null) return null;
  const member = await deps.store.members.findById(change.memberId);
  if (member === null) return null;
  await requireFreeEmail(deps, change.newEmail);
  if (!(await deps.store.members.update(member.id, { email: change.newEmail }))) return null;
  await endLogins(deps, member.id);
  return { ...member, email: change.newEmail };
}
