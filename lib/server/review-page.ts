/** What the reviewer pages read: the submissions list and one candidate's review. */
import { loadConfig } from "../config.ts";
import { hasStatus, type Invite, type InviteStatus } from "../invite/schema.ts";
import { reviewIdFor } from "../review/identity.ts";
import { type SubmissionStatus, submissionStatus } from "../review/status.ts";
import { loadSubmittedFiles } from "../services/submitted-files.ts";
import { createStores, type Stores } from "../storage/stores.ts";
import type { SubmittedFile } from "../submission/files.ts";
import type { TranscriptRecord } from "../transcription/record.ts";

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

export interface SubmissionRow {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly startedAt: string | null;
  readonly submittedAt: string | null;
  readonly status: SubmissionStatus;
  /** The last transcription run failed; the review page says why. */
  readonly transcriptionFailed: boolean;
}

function rowOf(invite: Invite, record: TranscriptRecord | null): SubmissionRow | null {
  const status = submissionStatus(invite, record);
  if (status === null) return null;
  return {
    id: reviewIdFor(invite.token),
    name: invite.name,
    email: invite.email,
    startedAt: "startedAt" in invite.state ? invite.state.startedAt : null,
    submittedAt: hasStatus(invite, "submitted") ? invite.state.submittedAt : null,
    status,
    transcriptionFailed: record?.status === "failed",
  };
}

const latest = (row: SubmissionRow) => Date.parse(row.submittedAt ?? row.startedAt ?? "") || 0;

/** Started invites, newest first (by submit, or by start while still in progress). "Test runs" test runs are left out. */
export async function submissionRows(stores: Pick<Stores, "invites" | "transcripts">): Promise<readonly SubmissionRow[]> {
  const [invites, records] = await Promise.all([stores.invites.listByStatus(STARTED_STATUSES), stores.transcripts.list()]);
  const byToken = new Map(records.map((record) => [record.token, record]));
  return invites
    .filter((invite) => !invite.isTest)
    .map((invite) => rowOf(invite, byToken.get(invite.token) ?? null))
    .filter((row): row is SubmissionRow => row !== null)
    .sort((a, b) => latest(b) - latest(a));
}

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
