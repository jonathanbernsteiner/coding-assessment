import type { Challenge } from "../challenges/schema.ts";
import { firstNameOf } from "../dashboard/cards.ts";
import { formatDeadline } from "../invite/deadline.ts";
import type { Invite } from "../invite/schema.ts";
import type { EmailSettings } from "./email-settings.ts";
import type { EmailType } from "./email-types.ts";
import type { MailMessage } from "./mailer.ts";
import type { PlaceholderValues } from "./template.ts";
import { typedEmail } from "./typed-email.ts";
import { plural } from "../format/plural.ts";

export interface InviteEmailInput {
  readonly to: string;
  readonly name: string;
  /** The candidate's own link (/c/<token>). */
  readonly link: string;
  readonly deadline: Date;
  readonly challengeTitle: string;
  /** The assessment's clock once the candidate starts. */
  readonly timeLimitMinutes: number;
}

/** The two emails that carry an invite's deadline: the first invitation (also resent) and the one after Extend deadline. */
export type InviteEmailType = Extract<EmailType, "invitation" | "deadline_extended">;

const MINUTES_PER_HOUR = 60;

/** The {{timeLimit}} of a candidate email: "30 minutes", "1 hour", "1 hour 15 minutes". */
export function timeLimitText(minutes: number): string {
  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  const rest = minutes % MINUTES_PER_HOUR;
  if (hours === 0) return plural(rest, "minute");
  return rest === 0 ? plural(hours, "hour") : `${plural(hours, "hour")} ${plural(rest, "minute")}`;
}

export function placeholderValuesOf(input: Omit<InviteEmailInput, "to">): PlaceholderValues {
  return { name: input.name, firstName: firstNameOf(input.name), challengeTitle: input.challengeTitle, deadline: formatDeadline(input.deadline), timeLimit: timeLimitText(input.timeLimitMinutes), link: input.link };
}

export function inviteEmail(input: InviteEmailInput, settings: EmailSettings, type: InviteEmailType = "invitation"): MailMessage {
  return typedEmail(type, settings, input.to, placeholderValuesOf(input));
}

/** The email for a stored invite: its name, email, deadline and its challenge's title and clock. */
export function inviteEmailFor(invite: Pick<Invite, "email" | "name" | "deadline">, challenge: Pick<Challenge, "title" | "timeLimitMinutes">, link: string, settings: EmailSettings, type: InviteEmailType = "invitation"): MailMessage {
  return inviteEmail({ to: invite.email, name: invite.name, link, deadline: new Date(invite.deadline), challengeTitle: challenge.title, timeLimitMinutes: challenge.timeLimitMinutes }, settings, type);
}
