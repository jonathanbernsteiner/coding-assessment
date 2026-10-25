/**
 * The status tiles above the Submissions table: All, Not started, Review pending, Reviewed, Expired. A tile is a
 * shortcut for the Filter's Status ticks, the one status state of the list: a click ticks its
 * statuses (Not started holds In progress too), a tile is active while exactly those are ticked, All while none is.
 * Pure.
 */
import { LIST_STATUS_LABELS, LIST_STATUSES, type ListStatus } from "../admin/list-status.ts";
import type { StatusFilter } from "../admin/status-filter.ts";
import type { SubmissionListRow } from "./row.ts";

export const TILES = ["all", ...LIST_STATUSES] as const;
export type Tile = (typeof TILES)[number];

export const TILE_LABELS: Readonly<Record<Tile, string>> = { all: "All", ...LIST_STATUS_LABELS };

/** The Status ticks a tile stands for; All for none. */
export const TILE_STATUSES: Readonly<Record<Tile, readonly StatusFilter[]>> = {
  all: [],
  not_started: ["not_started", "in_progress"],
  review_pending: ["review_pending"],
  reviewed: ["reviewed"],
  expired: ["expired"],
};

export const isTile = (value: string): value is Tile => (TILES as readonly string[]).includes(value);

/** The tile these Status ticks select, or null when they are not exactly one tile's. */
export function tileOfStatus(ticked: readonly StatusFilter[]): Tile | null {
  const isSame = (statuses: readonly StatusFilter[]) => statuses.length === ticked.length && statuses.every((status) => ticked.includes(status));
  return TILES.find((tile) => isSame(TILE_STATUSES[tile])) ?? null;
}

export type TileCounts = Readonly<Record<Tile, number>>;

/** What each tile would show of the rows given: the rows every other filter lets through (the hidden withdrawn left out). */
export function tileCounts(rows: readonly Pick<SubmissionListRow, "status">[]): TileCounts {
  const byStatus = (status: ListStatus) => rows.filter((row) => row.status.list === status).length;
  return { all: rows.length, ...(Object.fromEntries(LIST_STATUSES.map((status) => [status, byStatus(status)])) as Record<ListStatus, number>) };
}
