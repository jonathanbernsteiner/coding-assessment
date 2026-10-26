/** What the review page reads: one candidate's invite, notes, git log and submitted files. */
import { hasStatus, type Invite, type InviteStatus } from "../invite/schema.ts";
import { ALL_INVITE_STATUSES } from "../invite/stage.ts";
import { reviewIdFor } from "../review/identity.ts";
import { loadSubmittedRepo, type SubmittedRepo } from "../services/submitted-files.ts";
import type { Stores } from "../storage/stores.ts";
import { requestStores } from "./request-stores.ts";

/** Storage for the reviewer pages: the request's shared instance (request-stores.ts). */
export function reviewerStores(): Stores {
  return requestStores();
}

/** From the moment the clock started: an invite nobody opened, or one still booting, is not a submission. */
export const STARTED_STATUSES: readonly InviteStatus[] = ["active", "resetting", "submitting", "submitted"];

/**
 * Every started invite, for the review page, its switcher and its routes. Read as the whole list the
 * Submissions rows read too (lib/admin/find.ts), so the review page and its previous / next share one read.
 */
export const startedInvites = async (stores: Pick<Stores, "invites">): Promise<readonly Invite[]> =>
  (await stores.invites.listByStatus(ALL_INVITE_STATUSES)).filter((invite) => STARTED_STATUSES.includes(invite.state.status));

export async function findInviteByReviewId(stores: Pick<Stores, "invites">, id: string): Promise<Invite | null> {
  const invites = await startedInvites(stores);
  return invites.find((invite) => reviewIdFor(invite.token) === id) ?? null;
}

/** The candidate's NOTES.md and git log as stored at submit; null for what is missing. */
export async function submittedTexts(stores: Pick<Stores, "artifacts">, invite: Invite) {
  const submission = hasStatus(invite, "submitted") ? invite.state.submission : null;
  const read = async (key: string | undefined) => (key === undefined ? null : ((await stores.artifacts.get(key))?.toString("utf8") ?? null));
  const [notes, gitLog] = await Promise.all([read(submission?.notes?.key), read(submission?.gitLog.key)]);
  return { notes, gitLog };
}

/** The submitted repo: its files, none before a submit, or unreadable with the reason. */
export async function reviewRepo(stores: Pick<Stores, "artifacts">, invite: Invite): Promise<SubmittedRepo> {
  return hasStatus(invite, "submitted") ? loadSubmittedRepo(stores, invite) : { kind: "none" };
}
