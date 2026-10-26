/**
 * A short email to the teammate when something changed on their login that they should know about
 * (NIST SP 800-63B-4 4.6, "notify the subscriber"): the password changed or was reset, a recovery code
 * was used, two-factor was turned off or reset by an owner. Only while email sending is on; a failed
 * send is logged and never stops the change.
 */
import { renderEmail } from "../mail/invite-layout.ts";
import { emailFrameOf, valuesWithOrganisation } from "../mail/typed-email.ts";
import { firstNameOf } from "../dashboard/cards.ts";
import { logError } from "../log.ts";
import type { TeamDeps } from "./deps.ts";
import type { EmailLook, SecurityEmail } from "./email-change.ts";
import type { TeamMember } from "./schema.ts";

export const SECURITY_EVENTS = ["password-changed", "recovery-code-used", "two-factor-off", "two-factor-reset"] as const;
export type SecurityEvent = (typeof SECURITY_EVENTS)[number];

/** What the app hands lib/team to send these with; missing in tests and scripts. */
export interface SecurityNotifier {
  readonly look: () => Promise<EmailLook>;
  readonly send: (message: SecurityEmail) => Promise<void>;
}

const SENTENCES: Readonly<Record<SecurityEvent, string>> = {
  "password-changed": "The password of your {{company}} assessment reviews login was just changed, and every other login of yours ended.",
  "recovery-code-used": "One of your recovery codes was just used to log in to {{company}}'s assessment reviews. It works no more; New recovery codes under Settings, Individual gives you a fresh set.",
  "two-factor-off": "Two-factor authentication was just turned off for your {{company}} assessment reviews login.",
  "two-factor-reset": "An owner just reset the two-factor authentication of your {{company}} assessment reviews login. You set it up again at your next login.",
};
const SUBJECTS: Readonly<Record<SecurityEvent, string>> = {
  "password-changed": "[{{company}}] Your password was changed",
  "recovery-code-used": "[{{company}}] A recovery code was used",
  "two-factor-off": "[{{company}}] Two-factor was turned off",
  "two-factor-reset": "[{{company}}] Your two-factor was reset",
};

export function securityNoticeEmail(member: TeamMember, event: SecurityEvent, look: EmailLook): SecurityEmail {
  const body = ["Hi {{firstName}},", SENTENCES[event], "If this was not you, change your password now and tell an owner of your team."].join("\n\n");
  const values = { firstName: firstNameOf(member.name) };
  return { to: member.email, ...renderEmail({ subject: SUBJECTS[event], body, buttonLabel: "" }, valuesWithOrganisation(look.organisation, values), emailFrameOf(look, values)) };
}

/** Sends the notice when the app gave a notifier; never throws. */
export async function notifyMember(deps: TeamDeps, member: TeamMember, event: SecurityEvent): Promise<void> {
  if (deps.notifier === undefined || member.isMachine === true) return;
  try {
    await deps.notifier.send(securityNoticeEmail(member, event, await deps.notifier.look()));
  } catch (error: unknown) {
    logError(`Security notice ${event} to member ${member.id}`, error);
  }
}
