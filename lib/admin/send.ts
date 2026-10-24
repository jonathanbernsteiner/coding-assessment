import type { Invite } from "../invite/schema.ts";
import { tokenHint } from "../services/common.ts";
import { logError } from "../log.ts";
import { loadEmailSettings } from "../mail/email-settings.ts";
import { inviteEmailFor } from "../mail/invite-email.ts";
import type { Mailer } from "../mail/mailer.ts";
import type { AdminDeps } from "./deps.ts";
import { updateInvite, withVersion } from "./update.ts";

export interface SendResult {
  readonly invite: Invite;
  readonly isEmailed: boolean;
}

type SendDeps = Pick<AdminDeps, "invites" | "challenges" | "settings" | "now"> & { readonly mailer: Mailer };

/** Records the send on the invite; a failure to record is logged, the email is out either way. */
async function recordSent(deps: SendDeps, invite: Invite, sentAt: Date): Promise<Invite> {
  try {
    return (await updateInvite(deps, invite.token, (current) => withVersion(current, { emailedAt: sentAt.toISOString() }))).after;
  } catch (error: unknown) {
    logError(`Record the invitation email of invite ${tokenHint(invite.token)}`, error);
    return invite;
  }
}

/**
 * Sends the invitation email for `invite`, in the owner's email settings, and records when it went
 * out. Never throws for a failed send.
 */
export async function sendInvitation(deps: SendDeps, invite: Invite, link: string): Promise<SendResult> {
  try {
    const [challenge, settings] = await Promise.all([deps.challenges.get(invite.challengeId), loadEmailSettings(deps.settings)]);
    await deps.mailer.send(inviteEmailFor(invite, challenge, link, settings));
  } catch (error: unknown) {
    logError(`Send the invitation email of invite ${tokenHint(invite.token)}`, error);
    return { invite, isEmailed: false };
  }
  return { invite: await recordSent(deps, invite, deps.now()), isEmailed: true };
}
