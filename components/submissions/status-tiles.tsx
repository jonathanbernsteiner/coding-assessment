import Link from "next/link";
import { type ListLocation, listHref } from "../../lib/submissions/location.ts";
import type { SubmissionsQuery } from "../../lib/submissions/params.ts";
import { type Tile, type TileCounts, TILE_LABELS, TILE_STATUSES, TILES, tileOfStatus } from "../../lib/submissions/tiles.ts";
import { classNames } from "../admin/ui/class-names.ts";
import { SUBMISSIONS_TEXT as TEXT } from "./texts.ts";

interface StatusTilesProps {
  readonly location: ListLocation;
  readonly query: SubmissionsQuery;
  readonly counts: TileCounts;
}

interface TileProps {
  readonly label: string;
  readonly count: number;
  readonly href: string;
  readonly isActive: boolean;
  readonly title?: string;
  readonly kind: string;
}

/** One stat tile: an uppercase 11 px label over a mono 22 px count; a tile at 0 is greyed, and a link only while it can narrow something. */
function TileLink({ label, count, href, isActive, title, kind }: TileProps) {
  const content = (
    <>
      <span className="submissions-tile-label">{label}</span>
      <span className="submissions-tile-count">{count}</span>
    </>
  );
  const className = classNames("submissions-tile", isActive && "is-active", count === 0 && "is-empty");
  if (count === 0 && !isActive) {
    return (
      <span className={className} title={title} data-tile={kind}>
        {content}
      </span>
    );
  }
  return (
    <Link href={href} scroll={false} className={className} title={title} aria-current={isActive ? "true" : undefined} data-tile={kind}>
      {content}
    </Link>
  );
}

/** The statuses and nothing else. A click narrows the table; a click on the active tile takes it off again. */
export function StatusTiles({ location, query, counts }: StatusTilesProps) {
  // A tile ticks its statuses in the Filter (one status state); a click on the active one clears them again.
  const active = tileOfStatus(query.status);
  const tileHref = (tile: Tile) => listHref(location, { ...query, status: tile === active ? [] : TILE_STATUSES[tile], page: 1 });
  return (
    <nav className="submissions-tiles-band" aria-label={TEXT.tiles}>
      <div className="submissions-tiles">
        {TILES.map((tile) => (
          <TileLink key={tile} kind={tile} label={TILE_LABELS[tile]} count={counts[tile]} href={tileHref(tile)} isActive={tile === active} />
        ))}
      </div>
    </nav>
  );
}
