/**
 * The four statuses the company side shows, on top of the fine board status. Not started: invited, the code is not in
 * (a candidate inside their working time reads "In progress" on the chip and still counts here).
 * Review pending: the code is in, no decision yet. Reviewed: a decision Advance or Reject is set.
 * Expired: the deadline passed without a submission. Only the chip shows; the fine state stays a Filter choice (Video missing, Awaiting invite, Withdrawn). Pure.
 */
import { type BaseTone, type ChipStatus, STATUS_CHIPS } from "../../components/admin/ui/chip-tones.ts";
import { DEFAULT_DECISION, type DecisionKey } from "../decisions/schema.ts";
import { isPastDeadline } from "../invite/deadline.ts";
import { hasStatus, type Invite } from "../invite/schema.ts";
import type { TranscriptRecord } from "../transcription/record.ts";
import { type BoardStatus, boardStatusOf } from "./status.ts";

/** The buckets: one tile and one board column each. */
export const LIST_STATUSES = ["not_started", "review_pending", "reviewed", "expired"] as const;
export type ListStatus = (typeof LIST_STATUSES)[number];

/** What a chip can say: the four statuses plus In progress, which counts under Not started. */
export const STATUS_CHIP_KEYS = ["not_started", "in_progress", "review_pending", "reviewed", "expired"] as const satisfies readonly ChipStatus[];
export type StatusChipKey = (typeof STATUS_CHIP_KEYS)[number];

export const LIST_STATUS_LABELS: Readonly<Record<ListStatus, string>> = Object.fromEntries(LIST_STATUSES.map((key) => [key, STATUS_CHIPS[key].label])) as Record<ListStatus, string>;

/** One candidate's status as every list, card and header shows it. */
export interface StatusView {
  /** The fine board status underneath, for the detail word and the card menu. */
  readonly key: BoardStatus;
  /** The bucket: the tile and the board column. */
  readonly list: ListStatus;
  /** What the chip says: the bucket, or In progress inside Not started. */
  readonly chip: StatusChipKey;
  readonly label: string;
  readonly tone: BaseTone;
}

/** Review pending or Reviewed once the code is in, by the decision; before that Expired once the deadline passed, else Not started. */
export function listStatusOf(invite: Invite, decision: DecisionKey, now: Date): ListStatus {
  if (hasStatus(invite, "submitted")) return decision === DEFAULT_DECISION ? "review_pending" : "reviewed";
  return isPastDeadline(invite.deadline, now) ? "expired" : "not_started";
}

/** A fine status without its invite and decision: a test run's chip (never Reviewed). */
export function chipStatusOfFine(fine: BoardStatus): StatusChipKey {
  const submitted: readonly BoardStatus[] = ["video_missing", "submitted", "transcribed"];
  if (submitted.includes(fine)) return "review_pending";
  if (fine === "expired" || fine === "in_progress") return fine;
  return "not_started";
}

/** In progress is the only chip that differs from its bucket. */
const chipOf = (fine: BoardStatus, list: ListStatus): StatusChipKey => (fine === "in_progress" && list === "not_started" ? "in_progress" : list);

/** `progress` is what the chip reads when it differs from `fine`: a withdrawn candidate's state when withdrawn. */
export function statusViewOfFine(fine: BoardStatus, list: ListStatus, progress: BoardStatus = fine): StatusView {
  const chip = chipOf(progress, list);
  const look = STATUS_CHIPS[chip];
  return { key: fine, list, chip, label: look.label, tone: look.tone };
}

/**
 * The fine status, the four-way status on top and the chip, from what is stored. A withdrawn candidate stays as
 * they were when withdrawn: In progress for one who had started, Review pending once the code was in, never a later Expired.
 */
export function statusViewOf(invite: Invite, record: TranscriptRecord | null, now: Date, decision: DecisionKey = DEFAULT_DECISION): StatusView {
  const asOf = invite.withdrawn === null ? now : new Date(invite.withdrawn.at);
  const progress = boardStatusOf({ ...invite, withdrawn: null }, record, asOf);
  return statusViewOfFine(boardStatusOf(invite, record, asOf), listStatusOf(invite, decision, asOf), progress);
}

/** The decision on one invite out of the map the pages load; Pending without an entry. */
export const decisionOf = (token: string, decisions: ReadonlyMap<string, DecisionKey>): DecisionKey => decisions.get(token) ?? DEFAULT_DECISION;
