/** Where a submission stands, as the reviewers' list shows it. Pure. */
import type { Invite } from "../invite/schema.ts";
import { hasStatus } from "../invite/schema.ts";
import type { TranscriptRecord } from "../transcription/record.ts";
import { walkthroughVersionOf } from "./identity.ts";

export const SUBMISSION_STATUSES = ["in_progress", "submitted", "walkthrough_done", "transcribed"] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

export const SUBMISSION_STATUS_LABELS: Readonly<Record<SubmissionStatus, string>> = {
  in_progress: "In progress",
  submitted: "Submitted",
  walkthrough_done: "Walkthrough done",
  transcribed: "Transcribed",
};

/**
 * in progress: the clock runs. submitted: code is in, the walkthrough is not finished.
 * walkthrough done: recorded, transcripts not ready (yet). transcribed: transcripts of this
 * very walkthrough are ready. Null for an invite that was never started: not a submission.
 */
export function submissionStatus(invite: Invite, record: TranscriptRecord | null): SubmissionStatus | null {
  if (hasStatus(invite, "invited", "booting")) return null;
  if (!hasStatus(invite, "submitted")) return "in_progress";
  if (invite.state.walkthrough?.status !== "submitted") return "submitted";
  const current = record !== null && record.walkthroughVersion === walkthroughVersionOf(invite);
  return current && record.status === "ready" ? "transcribed" : "walkthrough_done";
}
