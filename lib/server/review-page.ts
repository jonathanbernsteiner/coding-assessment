/** What the review page reads: one candidate's invite, notes, git log and submitted files. */
import { loadConfig } from "../config.ts";
import { hasStatus, type Invite, type InviteStatus } from "../invite/schema.ts";
import { reviewIdFor } from "../review/identity.ts";
import { loadSubmittedFiles } from "../services/submitted-files.ts";
import { createStores, type Stores } from "../storage/stores.ts";
import type { SubmittedFile } from "../submission/files.ts";

/** Storage for the reviewer pages. Cheap: nothing here opens a connection. */
export function reviewerStores(): Stores {
  return createStores(loadConfig().storage);
}

export const REVIEW_TABS = ["overview", "code", "video"] as const;
export type ReviewTab = (typeof REVIEW_TABS)[number];

export function reviewTabOf(raw: unknown): ReviewTab {
  return REVIEW_TABS.find((tab) => tab === raw) ?? "overview";
}

export function reviewPath(id: string, tab: ReviewTab = "overview"): string {
  return tab === "overview" ? `/r/${id}` : `/r/${id}?tab=${tab}`;
}

/** From the moment the clock started: an invite nobody opened, or one still booting, is not a submission. */
const STARTED_STATUSES: readonly InviteStatus[] = ["active", "resetting", "submitting", "submitted"];

export async function findInviteByReviewId(stores: Pick<Stores, "invites">, id: string): Promise<Invite | null> {
  const invites = await stores.invites.listByStatus(STARTED_STATUSES);
  return invites.find((invite) => reviewIdFor(invite.token) === id) ?? null;
}

/** The candidate's NOTES.md and git log as stored at submit; null for what is missing. */
export async function submittedTexts(stores: Pick<Stores, "artifacts">, invite: Invite) {
  const submission = hasStatus(invite, "submitted") ? invite.state.submission : null;
  const read = async (key: string | undefined) => (key === undefined ? null : ((await stores.artifacts.get(key))?.toString("utf8") ?? null));
  const [notes, gitLog] = await Promise.all([read(submission?.notes?.key), read(submission?.gitLog.key)]);
  return { notes, gitLog };
}

/** The submitted repo; null when the invite has none or its tarball cannot be read. */
export async function reviewFiles(stores: Pick<Stores, "artifacts">, invite: Invite): Promise<readonly SubmittedFile[] | null> {
  return hasStatus(invite, "submitted") ? loadSubmittedFiles(stores, invite) : null;
}
