import { isPastDeadline } from "../invite/deadline.ts";
import { hasStatus, type Invite } from "../invite/schema.ts";
import { type InviteStage, stageOf } from "../invite/stage.ts";
import type { ChipStatus } from "../../components/admin/ui/chip-tones.ts";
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
  /** Marked as withdrawn: hidden from the board and the lists unless the Withdrawn filter is on. */
  withdrawn: "Withdrawn",
  /** Bulk uploaded, not invited yet: the board's "Awaiting invite" list. */
  uploaded: "Awaiting invite",
} as const;
export type BoardStatus = keyof typeof BOARD_STATUS_LABELS;

/** Invited candidates this long after their invite count as stale (the "Stale > 5d" tile). */
export const STALE_AFTER_DAYS = 5;
const DAY_MS = 86_400_000;

/**
 * Withdrawn and uploaded first. Then submitted code wins: Video missing until the walkthrough is in,
 * then Submitted, then Transcribed once its transcripts are ready. Then Expired once the deadline
 * passed; then In progress or Invited.
 */
export function boardStatusOf(invite: Invite, record: TranscriptRecord | null, now: Date): BoardStatus {
  if (invite.withdrawn !== null) return "withdrawn";
  if (hasStatus(invite, "uploaded")) return "uploaded";
  if (isVideoMissing(invite)) return "video_missing";
  if (hasStatus(invite, "submitted")) return submissionStatus(invite, record) === "transcribed" ? "transcribed" : "submitted";
  if (isPastDeadline(invite.deadline, now)) return "expired";
  return stageOf(invite) === "not_started" ? "invited" : "in_progress";
}

/** Not Started holds Invited, In Progress holds In progress, Completed holds everything submitted, Expired and Withdrawn. */
export function columnOf(status: BoardStatus): InviteStage {
  if (status === "invited" || status === "uploaded") return "not_started";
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
  /** Generate feedback: once the code is submitted. */
  readonly feedback: boolean;
  /** Reopen walkthrough: once the code is submitted; shown greyed before. */
  readonly reopen: boolean;
  /** Request missing video: only while the walkthrough is missing; shown greyed otherwise. */
  readonly missingVideo: boolean;
  /** Mark as withdrawn and Force delete: once the candidate started. */
  readonly withdraw: boolean;
  readonly forceDelete: boolean;
  /** Invite: an uploaded candidate who was never invited. */
  readonly invite: boolean;
}

const isOpen = (invite: Invite, now: Date) => !hasStatus(invite, "submitted") && !isPastDeadline(invite.deadline, now);
const isActiveRecord = (invite: Invite) => invite.withdrawn === null && !hasStatus(invite, "uploaded");
const hasStarted = (invite: Invite) => stageOf(invite) !== "not_started";

export const canCopyLink = (invite: Invite, now: Date) => isActiveRecord(invite) && isOpen(invite, now);
export const canResend = (invite: Invite, now: Date) => isActiveRecord(invite) && isOpen(invite, now) && stageOf(invite) === "not_started";
export const canExtend = (invite: Invite) => isActiveRecord(invite) && !hasStatus(invite, "submitted");
export const canRemove = (invite: Invite) => invite.withdrawn === null && stageOf(invite) === "not_started";
export const canViewReport = (invite: Invite) => hasStatus(invite, "submitted");
export const canReopen = (invite: Invite) => invite.withdrawn === null && hasStatus(invite, "submitted");
export const canRequestMissingVideo = (invite: Invite) => canReopen(invite) && isVideoMissing(invite);
export const canWithdraw = (invite: Invite) => invite.withdrawn === null && hasStarted(invite);
export const canForceDelete = (invite: Invite) => invite.withdrawn !== null || hasStarted(invite);

export function menuOf(invite: Invite, now: Date): MenuOffer {
  return {
    review: canViewReport(invite),
    copy: canCopyLink(invite, now),
    resend: canResend(invite, now),
    extend: canExtend(invite),
    remove: canRemove(invite),
    feedback: canViewReport(invite) && invite.withdrawn === null,
    reopen: canReopen(invite),
    missingVideo: canRequestMissingVideo(invite),
    withdraw: canWithdraw(invite),
    forceDelete: canForceDelete(invite),
    invite: hasStatus(invite, "uploaded"),
  };
}

/** The status chip for a board status; a withdrawn or uploaded candidate on a review page reads as Submitted or Invited. */
export function chipStatusOf(status: BoardStatus): ChipStatus {
  if (status === "withdrawn") return "submitted";
  return status === "uploaded" ? "invited" : status;
}
