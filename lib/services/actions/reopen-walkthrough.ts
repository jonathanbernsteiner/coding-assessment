/**
 * "Record the walkthrough again" and "Ask for the missing video": the video step opens
 * again for 1 to 30 days, to 11:59 PM PT. A re-record sets the recorded answers aside under a
 * version (the takes keep their folders) and the candidate starts the walkthrough afresh; a missing
 * video request only reopens the step. With `notify`, the candidate gets the matching email.
 */
import type { AdminDeps } from "../../admin/deps.ts";
import { ADMIN_MESSAGES, AdminError } from "../../admin/errors.ts";
import type { ReopenForm } from "../../admin/forms.ts";
import { requireListedInvite, updateInvite } from "../../admin/update.ts";
import { candidateLink } from "../../invite/new-invite.ts";
import { type ArchivedWalkthrough, hasStatus, type Invite, type InviteIn } from "../../invite/schema.ts";
import { reopenWalkthroughStep } from "../../invite/transitions.ts";
import { logError } from "../../log.ts";
import { loadEmailSettings } from "../../mail/email-settings.ts";
import { reopenEmailFor } from "../../mail/walkthrough-emails.ts";
import { isVideoMissing } from "../../walkthrough/resume.ts";
import { reopenWindowEnd } from "../../walkthrough/window.ts";
import { tokenHint } from "../common.ts";

export interface ReopenOutcome {
  readonly invite: InviteIn<"submitted">;
  readonly until: Date;
  /** The email went out (asked for, and sending is set up). */
  readonly isNotified: boolean;
}

/** The live recording with the questions it asked, set aside with the next version number; nothing when none was recorded. */
function archived(invite: InviteIn<"submitted">, reason: string, now: Date): readonly ArchivedWalkthrough[] {
  const { walkthrough, walkthroughArchive, questionSnapshot } = invite.state;
  if (walkthrough === null) return walkthroughArchive;
  return [...walkthroughArchive, { version: walkthroughArchive.length + 1, walkthrough, questionSnapshot, archivedAt: now.toISOString(), reason }];
}

function reopened(invite: Invite, form: ReopenForm, now: Date): InviteIn<"submitted"> {
  if (!hasStatus(invite, "submitted")) throw new AdminError(ADMIN_MESSAGES.reopenNotSubmitted);
  if (form.kind === "missing_video" && !isVideoMissing(invite)) throw new AdminError(ADMIN_MESSAGES.reopenVideoPresent);
  const reopen = { kind: form.kind, until: reopenWindowEnd(now, form.days).toISOString(), reason: form.reason, at: now.toISOString() };
  const archive = form.kind === "re_record" ? archived(invite, form.reason, now) : invite.state.walkthroughArchive;
  return reopenWalkthroughStep(invite, reopen, archive);
}

async function notify(deps: AdminDeps, invite: InviteIn<"submitted">, form: ReopenForm, until: Date, origin: string): Promise<boolean> {
  if (!form.notify || deps.mailer === null) return false;
  try {
    const [challenge, settings] = await Promise.all([deps.challenges.get(invite.challengeId), loadEmailSettings(deps.settings)]);
    await deps.mailer.send(reopenEmailFor({ kind: form.kind, invite, challenge, link: candidateLink(origin, invite.token), until }, settings));
    return true;
  } catch (error: unknown) {
    logError(`Send the ${form.kind} email of invite ${tokenHint(invite.token)}`, error);
    return false;
  }
}

/** Reopens the video step for `form.days` days and, when asked, emails the candidate. Refuses before the submit. */
export async function reopenWalkthrough(deps: AdminDeps, token: string, form: ReopenForm, origin: string): Promise<ReopenOutcome> {
  await requireListedInvite(deps, token);
  const { after } = await updateInvite(deps, token, (invite) => reopened(invite, form, deps.now()));
  if (!hasStatus(after, "submitted") || after.state.reopen === null) throw new Error("The reopened invite lost its window");
  const until = new Date(after.state.reopen.until);
  return { invite: after, until, isNotified: await notify(deps, after, form, until, origin) };
}
