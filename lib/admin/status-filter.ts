/**
 * The Status group of every Filter popover (Submissions, the role board, a challenge's Submissions tab):
 * what the chips say, Not started, In progress, Review pending, Reviewed, Expired, plus Withdrawn,
 * whose candidates stay hidden until it is ticked. Pure and light: the browser's
 * filter bars import it.
 */
import { STATUS_CHIPS } from "../../components/admin/ui/chip-tones.ts";
import type { BoardStatus } from "./status.ts";
import type { StatusChipKey } from "./list-status.ts";

export const WITHDRAWN_FILTER = "withdrawn";
/** Fine states a chip no longer names, reachable as Status choices. */
export const FINE_FILTERS = ["video_missing", "uploaded"] as const satisfies readonly BoardStatus[];
type FineFilter = (typeof FINE_FILTERS)[number];

export const STATUS_FILTERS = ["not_started", "in_progress", "review_pending", "reviewed", "expired", ...FINE_FILTERS, WITHDRAWN_FILTER] as const satisfies readonly (StatusChipKey | FineFilter | typeof WITHDRAWN_FILTER)[];
export type StatusFilter = (typeof STATUS_FILTERS)[number];

const STATUS_FILTER_LABELS: Readonly<Record<StatusFilter, string>> = {
  not_started: STATUS_CHIPS.not_started.label,
  in_progress: STATUS_CHIPS.in_progress.label,
  review_pending: STATUS_CHIPS.review_pending.label,
  reviewed: STATUS_CHIPS.reviewed.label,
  expired: STATUS_CHIPS.expired.label,
  video_missing: "Video missing",
  uploaded: "Awaiting invite",
  withdrawn: "Withdrawn",
};

export const STATUS_FILTER_OPTIONS: readonly { readonly value: StatusFilter; readonly label: string }[] = STATUS_FILTERS.map((value) => ({ value, label: STATUS_FILTER_LABELS[value] }));

export const isStatusFilter = (value: string): value is StatusFilter => (STATUS_FILTERS as readonly string[]).includes(value);

/** The options for the statuses that occur among these, in the usual order: what their chips say, and Withdrawn when anyone is. */
export function presentStatusOptions(statuses: readonly FilterableStatus[]): readonly { readonly value: StatusFilter; readonly label: string }[] {
  const isFine = (key: BoardStatus): key is FineFilter => (FINE_FILTERS as readonly string[]).includes(key);
  const present = new Set(statuses.flatMap((status) => (status.key === "withdrawn" ? [WITHDRAWN_FILTER] : isFine(status.key) ? [status.chip, status.key] : [status.chip])));
  return STATUS_FILTER_OPTIONS.filter((option) => present.has(option.value));
}

/** What the filter reads of a status: the fine state (for withdrawn) and what the chip says. */
export interface FilterableStatus {
  readonly key: BoardStatus;
  readonly chip: StatusChipKey;
}

/** A withdrawn candidate shows only while Withdrawn is ticked; anyone else matches their chip's tick or their fine state's (Video missing, Awaiting invite), or anything while nothing is ticked. */
export function matchesStatusFilter(status: FilterableStatus, ticked: readonly string[]): boolean {
  if (status.key === "withdrawn") return ticked.includes(WITHDRAWN_FILTER);
  return ticked.length === 0 || ticked.includes(status.chip) || ticked.includes(status.key);
}
