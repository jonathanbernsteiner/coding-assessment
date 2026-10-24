/** What the candidate details view reads: one candidate's history, oldest first. */
import { ALL_INVITE_STATUSES } from "../invite/stage.ts";
import type { Invite } from "../invite/schema.ts";
import { reviewIdFor } from "../review/identity.ts";
import type { EventRepository } from "../storage/event-repository.ts";
import type { InviteRepository } from "../storage/invite-repository.ts";
import { type HistoryEntry, historyEntries } from "./timeline.ts";

export async function candidateHistory(events: EventRepository, token: string): Promise<readonly HistoryEntry[]> {
  return historyEntries(await events.listByToken(token));
}

/** The invite behind a review id in any state, removed ones too: their history stays readable. */
export async function findAnyByReviewId(invites: InviteRepository, reviewId: string): Promise<Invite | null> {
  return (await invites.listByStatus(ALL_INVITE_STATUSES)).find((invite) => reviewIdFor(invite.token) === reviewId) ?? null;
}
