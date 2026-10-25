import { STATUS_CHIPS } from "../../components/admin/ui/chip-tones.ts";
import type { BoardStatus } from "./status.ts";
import type { StatusChipKey } from "./list-status.ts";

export const WITHDRAWN_FILTER = "withdrawn";

export const STATUS_FILTERS = ["not_started", "in_progress", "review_pending", "reviewed", "expired", WITHDRAWN_FILTER] as const satisfies readonly (StatusChipKey | typeof WITHDRAWN_FILTER)[];
export type StatusFilter = (typeof STATUS_FILTERS)[number];

export const STATUS_FILTER_LABELS: Readonly<Record<StatusFilter, string>> = {
  not_started: STATUS_CHIPS.not_started.label,
  in_progress: STATUS_CHIPS.in_progress.label,
  review_pending: STATUS_CHIPS.review_pending.label,
  reviewed: STATUS_CHIPS.reviewed.label,
  expired: STATUS_CHIPS.expired.label,
  withdrawn: "Withdrawn",
};

export const STATUS_FILTER_OPTIONS: readonly { readonly value: StatusFilter; readonly label: string }[] = STATUS_FILTERS.map((value) => ({ value, label: STATUS_FILTER_LABELS[value] }));

export const isStatusFilter = (value: string): value is StatusFilter => (STATUS_FILTERS as readonly string[]).includes(value);

/** The options for the statuses that occur among these, in the usual order: what their chips say, and Withdrawn when anyone is. */
export function presentStatusOptions(statuses: readonly FilterableStatus[]): readonly { readonly value: StatusFilter; readonly label: string }[] {
  const present = new Set(statuses.map((status) => (status.key === "withdrawn" ? WITHDRAWN_FILTER : status.chip)));
  return STATUS_FILTER_OPTIONS.filter((option) => present.has(option.value));
}

/** What the filter reads of a status: the fine state (for withdrawn) and what the chip says. */
export interface FilterableStatus {
  readonly key: BoardStatus;
  readonly chip: StatusChipKey;
}

/** A withdrawn candidate shows only while Withdrawn is ticked; anyone else matches their chip's tick, or anything while nothing is ticked. */
export function matchesStatusFilter(status: FilterableStatus, ticked: readonly string[]): boolean {
  if (status.key === "withdrawn") return ticked.includes(WITHDRAWN_FILTER);
  return ticked.length === 0 || ticked.includes(status.chip);
}
