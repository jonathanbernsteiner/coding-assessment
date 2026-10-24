import type { Invite } from "../invite/schema.ts";
import { ALL_INVITE_STATUSES } from "../invite/stage.ts";
import { reviewIdFor } from "../review/identity.ts";
import type { InviteRepository } from "../storage/invite-repository.ts";

/** Every invite still on the board (removed candidates left out). */
export async function listedInvites(invites: InviteRepository): Promise<readonly Invite[]> {
  return (await invites.listByStatus(ALL_INVITE_STATUSES)).filter((invite) => invite.removedAt === null);
}

/** The listed invite behind a review id, in any state. */
export async function findListedByReviewId(invites: InviteRepository, reviewId: string): Promise<Invite | null> {
  return (await listedInvites(invites)).find((invite) => reviewIdFor(invite.token) === reviewId) ?? null;
}
