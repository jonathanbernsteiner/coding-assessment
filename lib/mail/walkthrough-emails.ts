import type { Challenge } from "../challenges/schema.ts";
import type { Invite, ReopenKind } from "../invite/schema.ts";
import type { EmailSettings } from "./email-settings.ts";
import { placeholderValuesOf } from "./invite-email.ts";
import type { MailMessage } from "./mailer.ts";
import { typedEmail } from "./typed-email.ts";

export interface ReopenEmailInput {
  /** The reopen kinds are the email types of the same name. */
  readonly kind: ReopenKind;
  readonly invite: Pick<Invite, "email" | "name">;
  readonly challenge: Pick<Challenge, "title" | "timeLimitMinutes">;
  /** The candidate's own link (/c/<token>). */
  readonly link: string;
  /** When the reopened window closes. */
  readonly until: Date;
}

/** The re-record or missing-video email for one candidate; {{deadline}} is the window's end. */
export function reopenEmailFor({ kind, invite, challenge, link, until }: ReopenEmailInput, settings: EmailSettings): MailMessage {
  return typedEmail(kind, settings, invite.email, placeholderValuesOf({ name: invite.name, link, deadline: until, challengeTitle: challenge.title, timeLimitMinutes: challenge.timeLimitMinutes }));
}
