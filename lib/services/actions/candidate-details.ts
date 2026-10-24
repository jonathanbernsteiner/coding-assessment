/** "Candidate details": a corrected name or email. The new email must not be on this challenge already. */
import type { AdminDeps } from "../../admin/deps.ts";
import { ADMIN_MESSAGES, AdminError } from "../../admin/errors.ts";
import type { DetailsForm } from "../../admin/forms.ts";
import { requireListedInvite, updateInvite, withVersion } from "../../admin/update.ts";
import type { Invite } from "../../invite/schema.ts";

export interface DetailsOutcome {
  readonly invite: Invite;
  /** The email changed: the candidate needs the new link address, and an Invited one a resent invite. */
  readonly isEmailChanged: boolean;
}

export async function updateCandidateDetails(deps: Pick<AdminDeps, "invites" | "now">, token: string, form: DetailsForm): Promise<DetailsOutcome> {
  const current = await requireListedInvite(deps, token);
  const isEmailChanged = form.email !== current.email;
  if (isEmailChanged) {
    const others = (await deps.invites.listByEmail(form.email)).filter((invite) => invite.token !== token && invite.removedAt === null && invite.challengeId === current.challengeId);
    if (others.length > 0) throw new AdminError(ADMIN_MESSAGES.duplicate(form.email));
  }
  if (!isEmailChanged && form.name === current.name) return { invite: current, isEmailChanged: false };
  const { after } = await updateInvite(deps, token, (invite) => withVersion(invite, { name: form.name, email: form.email }));
  return { invite: after, isEmailChanged };
}
