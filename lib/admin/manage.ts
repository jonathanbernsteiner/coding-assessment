/** The card menu's actions: Resend email, Extend deadline, Remove candidate. */
import type { Challenge } from "../challenges/schema.ts";
import { formatDeadline } from "../invite/deadline.ts";
import { candidateLink } from "../invite/new-invite.ts";
import { hasStatus, type Invite } from "../invite/schema.ts";
import { stageOf } from "../invite/stage.ts";
import type { AdminDeps } from "./deps.ts";
import { ADMIN_MESSAGES, AdminError } from "./errors.ts";
import { extendedDeadline } from "./extension.ts";
import type { ExtendForm } from "./forms.ts";
import { sendInvitation } from "./send.ts";
import { canExtend, canRemove, canResend } from "./status.ts";
import { requireListedInvite, updateInvite, withVersion } from "./update.ts";

/** Sends the identical invitation again, now: same link, same deadline. Only while still Invited. */
export async function resendInvitation(deps: AdminDeps, token: string, origin: string): Promise<Invite> {
  if (deps.mailer === null) throw new AdminError(ADMIN_MESSAGES.mailNotReady);
  const invite = await requireListedInvite(deps, token);
  if (!canResend(invite, deps.now())) throw new AdminError(ADMIN_MESSAGES.resendNotInvited);
  const sent = await sendInvitation({ ...deps, mailer: deps.mailer }, invite, candidateLink(origin, token));
  if (!sent.isEmailed) throw new AdminError(ADMIN_MESSAGES.sendFailed);
  return sent.invite;
}

function extended(invite: Invite, challenge: Pick<Challenge, "deadlineDays">, form: ExtendForm, now: Date): Invite {
  if (!canExtend(invite)) throw new AdminError(ADMIN_MESSAGES.extendSubmitted);
  if (hasStatus(invite, "booting", "resetting", "submitting")) throw new AdminError(ADMIN_MESSAGES.busy);
  const deadline = extendedDeadline(invite, challenge, form.days, now);
  if (deadline.getTime() <= now.getTime()) throw new AdminError(ADMIN_MESSAGES.extendPast(formatDeadline(deadline)));
  const extension = { days: form.days, reason: form.reason, at: now.toISOString() };
  return withVersion(invite, { deadline: deadline.toISOString(), extension });
}

export interface ExtendOutcome {
  readonly invite: Invite;
  /** The invitation went out again with the new date (asked for, candidate not started, email set up). */
  readonly isNotified: boolean;
}

/** Extend deadline: replaces any earlier extension; optionally sends a not yet started candidate the deadline extended email. */
export async function extendDeadline(deps: AdminDeps, token: string, form: ExtendForm, origin: string): Promise<ExtendOutcome> {
  const current = await requireListedInvite(deps, token);
  const challenge = await deps.challenges.get(current.challengeId);
  const { after } = await updateInvite(deps, token, (invite) => extended(invite, challenge, form, deps.now()));
  if (!form.notify || deps.mailer === null || stageOf(after) !== "not_started") return { invite: after, isNotified: false };
  const sent = await sendInvitation({ ...deps, mailer: deps.mailer }, after, candidateLink(origin, token), "deadline_extended");
  return { invite: sent.invite, isNotified: sent.isEmailed };
}

/** Remove candidate: only before they start. A soft delete; the link stops working at once. */
export async function removeCandidate(deps: AdminDeps, token: string): Promise<Invite> {
  const { after } = await updateInvite(deps, token, (invite) => {
    if (!canRemove(invite)) throw new AdminError(ADMIN_MESSAGES.removeStarted);
    return withVersion(invite, { removedAt: deps.now().toISOString() });
  });
  return after;
}
