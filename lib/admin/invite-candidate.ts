import { UnknownChallengeError } from "../challenges/registry.ts";
import { candidateLink } from "../invite/new-invite.ts";
import type { Invite } from "../invite/schema.ts";
import { createInvite } from "../services/create-invite.ts";
import type { AdminDeps } from "./deps.ts";
import { ADMIN_MESSAGES, AdminError } from "./errors.ts";
import { CHALLENGE_MESSAGE, type InviteForm } from "./forms.ts";
import { sendInvitation } from "./send.ts";

export interface InviteOutcome {
  readonly invite: Invite;
  readonly link: string;
  /** True once the invitation email went out. */
  readonly isEmailed: boolean;
  /** Why it was not emailed (not set up, or sending failed); null when it was. */
  readonly notice: string | null;
}

/** Same email, same challenge. Removed candidates do not count: they can be invited again. */
async function refuseDuplicate(deps: Pick<AdminDeps, "invites">, form: InviteForm): Promise<void> {
  const listed = (await deps.invites.listByEmail(form.email)).filter((invite) => invite.removedAt === null && invite.challengeId === form.challengeId);
  if (listed.length > 0) throw new AdminError(ADMIN_MESSAGES.duplicate(form.email));
}

/**
 * Invite Candidate: refuses an email already invited to this challenge, stores the invite, then
 * emails it when sending is set up. A failed send keeps the invite, so its link can still be copied.
 */
export async function inviteCandidate(deps: AdminDeps, form: InviteForm, origin: string): Promise<InviteOutcome> {
  await refuseDuplicate(deps, form);
  // The id is well formed; whether the challenge exists (uploaded ones included) is the catalog's call.
  const created = await createInvite(deps, form).catch((error: unknown) => {
    if (error instanceof UnknownChallengeError) throw new AdminError(CHALLENGE_MESSAGE);
    throw error;
  });
  const link = candidateLink(origin, created.token);
  if (deps.mailer === null) return { invite: created, link, isEmailed: false, notice: ADMIN_MESSAGES.mailNotReady };
  const sent = await sendInvitation({ ...deps, mailer: deps.mailer }, created, link);
  return { invite: sent.invite, link, isEmailed: sent.isEmailed, notice: sent.isEmailed ? null : ADMIN_MESSAGES.sendFailed };
}
