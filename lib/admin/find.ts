import type { Invite } from "../invite/schema.ts";
import { ALL_INVITE_STATUSES } from "../invite/stage.ts";
import { reviewIdFor } from "../review/identity.ts";
import type { InviteRepository } from "../storage/invite-repository.ts";

/** On the company pages: not removed, and not a "Test runs" test run. */
export function isListed(invite: Invite): boolean {
  return invite.removedAt === null && !invite.isTest;
}

/** Every invite still on the board (removed candidates and test runs left out). */
export async function listedInvites(invites: InviteRepository): Promise<readonly Invite[]> {
  return (await invites.listByStatus(ALL_INVITE_STATUSES)).filter(isListed);
}

/** The listed invite behind a review id, in any state. */
export async function findListedByReviewId(invites: InviteRepository, reviewId: string): Promise<Invite | null> {
  return (await listedInvites(invites)).find((invite) => reviewIdFor(invite.token) === reviewId) ?? null;
}
