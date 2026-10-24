/** The status tiles above the Submissions table: one click narrows the list; the counts are of the whole list. Pure. */
import { DEFAULT_DECISION } from "../decisions/schema.ts";
import type { SubmissionListRow } from "./row.ts";

export const TILES = ["all", "open", "decided", "video_missing", "expired"] as const;
export type Tile = (typeof TILES)[number];
export const DEFAULT_TILE: Tile = "all";

export const TILE_LABELS: Readonly<Record<Tile, string>> = {
  all: "All",
  /** Code and walkthrough in, the decision still Pending. */
  open: "Open",
  /** Advance or Reject set. */
  decided: "Decided",
  /** Code submitted, walkthrough not recorded. */
  video_missing: "Video missing",
  /** Deadline passed with nothing submitted. */
  expired: "Expired",
};

const isFullySubmitted = (row: SubmissionListRow) => row.status === "submitted" || row.status === "transcribed";

export function tileMatches(row: SubmissionListRow, tile: Tile): boolean {
  switch (tile) {
    case "all":
      return true;
    case "open":
      return isFullySubmitted(row) && row.decision === DEFAULT_DECISION;
    case "decided":
      return row.decision !== DEFAULT_DECISION;
    case "video_missing":
      return row.status === "video_missing";
    case "expired":
      return row.status === "expired";
  }
}

export type TileCounts = Readonly<Record<Tile, number>>;

export function tileCounts(rows: readonly SubmissionListRow[]): TileCounts {
  return Object.fromEntries(TILES.map((tile) => [tile, rows.filter((row) => tileMatches(row, tile)).length])) as TileCounts;
}
