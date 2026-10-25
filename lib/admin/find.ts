import type { Invite } from "../invite/schema.ts";
import { ALL_INVITE_STATUSES } from "../invite/stage.ts";
import { reviewIdFor } from "../review/identity.ts";
import type { InviteRepository } from "../storage/invite-repository.ts";

/** A real candidate's record: not removed, and not a "Test runs" test run. Withdrawn and uploaded ones included (the board shows them apart). */
export function isOnBoard(invite: Invite): boolean {
  return invite.removedAt === null && !invite.isTest;
}

/** On the company pages: on the board, invited (not merely uploaded) and not withdrawn. */
export function isListed(invite: Invite): boolean {
  return isOnBoard(invite) && invite.withdrawn === null && invite.state.status !== "uploaded";
}

/** The Submissions lists: everyone invited, the withdrawn included (the lists hide them until their filter is ticked), the merely uploaded not. */
export function isSubmissionListed(invite: Invite): boolean {
  return isOnBoard(invite) && invite.state.status !== "uploaded";
}

/** Every invite still on the board (removed candidates and test runs left out). */
export async function listedInvites(invites: InviteRepository): Promise<readonly Invite[]> {
  return (await invites.listByStatus(ALL_INVITE_STATUSES)).filter(isListed);
}

/** Every invite of the Submissions lists: the listed ones plus the withdrawn. */
export async function submissionInvites(invites: InviteRepository): Promise<readonly Invite[]> {
  return (await invites.listByStatus(ALL_INVITE_STATUSES)).filter(isSubmissionListed);
}

/** The listed invites plus the withdrawn and the uploaded ones, for the role board. */
export async function boardInvites(invites: InviteRepository): Promise<readonly Invite[]> {
  return (await invites.listByStatus(ALL_INVITE_STATUSES)).filter(isOnBoard);
}

/** The invite behind a review id, in any state but removed. */
export async function findListedByReviewId(invites: InviteRepository, reviewId: string): Promise<Invite | null> {
  return (await boardInvites(invites)).find((invite) => reviewIdFor(invite.token) === reviewId) ?? null;
}
