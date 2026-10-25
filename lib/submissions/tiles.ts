/** The status tiles above the Submissions table: All, Invited, Completed, Controlled; one click narrows the list, the counts are of the whole list. Pure. */
import { LIST_STATUS_LABELS, LIST_STATUSES, type ListStatus } from "../admin/list-status.ts";
import type { SubmissionListRow } from "./row.ts";

export const TILES = ["all", ...LIST_STATUSES] as const;
export type Tile = (typeof TILES)[number];
export const DEFAULT_TILE: Tile = "all";

export const TILE_LABELS: Readonly<Record<Tile, string>> = { all: "All", ...LIST_STATUS_LABELS };

export const tileMatches = (row: SubmissionListRow, tile: Tile): boolean => tile === "all" || row.status.list === tile;

export type TileCounts = Readonly<Record<Tile, number>>;

/** What each tile would show of the rows given (the caller leaves the hidden withdrawn out). */
export function tileCounts(rows: readonly SubmissionListRow[]): TileCounts {
  const byStatus = (status: ListStatus) => rows.filter((row) => row.status.list === status).length;
  return { all: rows.length, ...(Object.fromEntries(LIST_STATUSES.map((status) => [status, byStatus(status)])) as Record<ListStatus, number>) };
}
