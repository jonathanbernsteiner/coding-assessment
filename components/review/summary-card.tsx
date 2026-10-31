import type { StatTile } from "../../lib/review/stat-tiles.ts";
import { FileTextIcon } from "../admin/board/board-icons.tsx";
import { REVIEW_TEXT } from "./texts.ts";

/**
 * A 36 px strip with the blue mark and "SUBMISSION", then one cell per number with an uppercase label, a
 * mono 22 px value and a muted sub line, 1 px lines between the cells. The numbers:
 * Commits, Files touched, Session time, Walkthrough answers, Submitted and AI prompts.
 */
export function SummaryCard({ tiles }: { readonly tiles: readonly StatTile[] }) {
  return (
    <section className="dx-card review-summary" aria-label={REVIEW_TEXT.summary}>
      <div className="dx-summary-head">
        <span className="dx-summary-mark">
          <FileTextIcon />
        </span>
        <h2>{REVIEW_TEXT.summary}</h2>
      </div>
      <dl className="review-stats">
        {tiles.map((tile) => (
          <div key={tile.id} className="review-stat" data-stat={tile.id}>
            <dt>{tile.label}</dt>
            <dd className="review-stat-value">{tile.value}</dd>
            {tile.sub === null ? null : <dd className="review-stat-sub">{tile.sub}</dd>}
          </div>
        ))}
      </dl>
    </section>
  );
}
