/**
 * The two emails that carry a teammate's one-time link (lib/team/link-delivery.ts): the invitation to review
 * challenges, and a password reset an owner sends.
 */
import { firstNameOf } from "../dashboard/cards.ts";
import { SETUP_LINK_HOURS } from "../team/policy.ts";
import type { EmailSettings } from "./email-settings.ts";
import type { MailMessage } from "./mailer.ts";
import type { PlaceholderValues } from "./template.ts";
import { typedEmail } from "./typed-email.ts";

interface LinkEmailInput {
  readonly to: string;
  readonly name: string;
  /** The one-time link (/r/setup/<token>). */
  readonly link: string;
  readonly inviter: string;
  /** How long the link works; SETUP_LINK_HOURS unless said otherwise (Forgot password's links are shorter). */
  readonly linkHours?: number;
}

export interface TeammateInvitationInput extends LinkEmailInput {
  /** The role's label, "Owner" or "Reviewer". */
  readonly role: string;
}

export type PasswordResetInput = LinkEmailInput;

function linkValues(input: LinkEmailInput): PlaceholderValues {
  return { name: input.name, firstName: firstNameOf(input.name), inviter: input.inviter, link: input.link, linkHours: String(input.linkHours ?? SETUP_LINK_HOURS) };
}

/** "[Coding Assessment] Join the reviewers": who added them, as what, and the button to set a password. */
export function teammateInvitationEmail(input: TeammateInvitationInput, settings: EmailSettings): MailMessage {
  return typedEmail("teammate_invitation", settings, input.to, { ...linkValues(input), role: input.role });
}

/** "[Coding Assessment] Choose a new password": the reset link an owner sent; the current password works until it is used. */
export function passwordResetEmail(input: PasswordResetInput, settings: EmailSettings): MailMessage {
  return typedEmail("password_reset", settings, input.to, linkValues(input));
}
