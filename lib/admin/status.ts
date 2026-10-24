import { isPastDeadline } from "../invite/deadline.ts";
import { hasStatus, type Invite } from "../invite/schema.ts";
import { type InviteStage, stageOf } from "../invite/stage.ts";
import { submissionStatus } from "../review/status.ts";
import type { TranscriptRecord } from "../transcription/record.ts";
import { isVideoMissing } from "../walkthrough/resume.ts";

export const BOARD_STATUS_LABELS = {
  invited: "Invited",
  in_progress: "In progress",
  /** The code is in, the video walkthrough is not: the candidate can still come back and finish it. */
  video_missing: "Video missing",
  submitted: "Submitted",
  transcribed: "Transcribed",
  expired: "Expired",
} as const;
export type BoardStatus = keyof typeof BOARD_STATUS_LABELS;

/** Invited candidates this long after their invite count as stale (the "Stale > 5d" tile). */
export const STALE_AFTER_DAYS = 5;
const DAY_MS = 86_400_000;

/**
 * Submitted code wins: Video missing until the walkthrough is in, then Submitted, then Transcribed once
 * its transcripts are ready. Then Expired once the deadline passed; then In progress or Invited.
 */
export function boardStatusOf(invite: Invite, record: TranscriptRecord | null, now: Date): BoardStatus {
  if (isVideoMissing(invite)) return "video_missing";
  if (hasStatus(invite, "submitted")) return submissionStatus(invite, record) === "transcribed" ? "transcribed" : "submitted";
  if (isPastDeadline(invite.deadline, now)) return "expired";
  return stageOf(invite) === "not_started" ? "invited" : "in_progress";
}

/** Not Started holds Invited, In Progress holds In progress, Completed holds everything submitted plus Expired. */
export function columnOf(status: BoardStatus): InviteStage {
  if (status === "invited") return "not_started";
  return status === "in_progress" ? "in_progress" : "completed";
}

export const isStale = (invite: Invite, status: BoardStatus, now: Date) =>
  status === "invited" && now.getTime() - Date.parse(invite.createdAt) > STALE_AFTER_DAYS * DAY_MS;

/** Which card menu items a candidate gets; the services check the same rules again. */
export interface MenuOffer {
  readonly review: boolean;
  readonly copy: boolean;
  readonly resend: boolean;
  readonly extend: boolean;
  readonly remove: boolean;
}

const isOpen = (invite: Invite, now: Date) => !hasStatus(invite, "submitted") && !isPastDeadline(invite.deadline, now);

export const canCopyLink = (invite: Invite, now: Date) => isOpen(invite, now);
export const canResend = (invite: Invite, now: Date) => isOpen(invite, now) && stageOf(invite) === "not_started";
export const canExtend = (invite: Invite) => !hasStatus(invite, "submitted");
export const canRemove = (invite: Invite) => stageOf(invite) === "not_started";
export const canViewReport = (invite: Invite) => hasStatus(invite, "submitted");

export function menuOf(invite: Invite, now: Date): MenuOffer {
  return { review: canViewReport(invite), copy: canCopyLink(invite, now), resend: canResend(invite, now), extend: canExtend(invite), remove: canRemove(invite) };
}
