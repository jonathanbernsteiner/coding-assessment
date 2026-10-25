import { AdminError } from "../admin/errors.ts";
import { notLiveReason } from "../challenges/invite-choices.ts";
import { findRoleByTitle } from "../challenges/roles.ts";
import type { Challenge } from "../challenges/schema.ts";
import { buildInvite } from "../invite/new-invite.ts";
import { type Invite, newInviteInputSchema } from "../invite/schema.ts";
import type { RoleCatalog } from "../roles/store.ts";
import { ROLE_MESSAGES } from "../roles/texts.ts";
import type { Deps } from "./deps.ts";

/** The roles are the company side's: a candidate flow, a script or a seed has none and invites straight away. */
export type CreateInviteDeps = Pick<Deps, "invites" | "challenges" | "now"> & { readonly roles?: RoleCatalog };

/**
 * The company side invites only to a live challenge of an open role, the rule the Invite dialog lists
 * by (lib/challenges/invite-choices.ts): not archived, at least one question, and the role not filled. Throws an AdminError with the sentence the dialog shows.
 */
export async function refuseNotInvitable(roles: RoleCatalog, challenge: Challenge): Promise<void> {
  const reason = notLiveReason(challenge);
  if (reason !== null) throw new AdminError(reason);
  const role = findRoleByTitle(await roles.list(), challenge.role);
  if (role !== null && !role.isOpen) throw new AdminError(ROLE_MESSAGES.closed);
}

/** Validates name and email, then stores a fresh invite. Throws a ZodError for bad input, an AdminError on a challenge that takes no invites (company side). */
export async function createInvite(deps: CreateInviteDeps, input: unknown): Promise<Invite> {
  const parsed = newInviteInputSchema.parse(input);
  const challenge = await deps.challenges.get(parsed.challengeId);
  if (deps.roles !== undefined) await refuseNotInvitable(deps.roles, challenge);
  const invite = buildInvite(parsed, challenge, deps.now());
  await deps.invites.create(invite);
  return invite;
}
