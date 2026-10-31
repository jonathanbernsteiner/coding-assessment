import { useState } from "react";
import { filterRows, totalOf } from "../../lib/capture/aggregate.ts";
import { CAPTURE_KINDS, type CaptureFilter, type CaptureView, STREAM_OF_KIND } from "../../lib/capture/schema.ts";
import { formatDateTime, formatTime } from "../../lib/format/dates.ts";
import { InfoIcon } from "./info-icon.tsx";
import { CAPTURE_TEXT } from "./texts.ts";

/** Rows shown before "Show all". */
const RECENT_ROWS = 8;
const FILTERS: readonly CaptureFilter[] = ["all", ...CAPTURE_KINDS];

interface ChipsProps {
  readonly view: CaptureView;
  readonly active: CaptureFilter;
  readonly onPick: (filter: CaptureFilter) => void;
}

function Chips({ view, active, onPick }: ChipsProps) {
  // A stream nothing was stored for counts "—", not 0: its honesty line says why.
  const isMissing = (filter: CaptureFilter) => filter !== "all" && view.missing.some((missing) => missing.stream === STREAM_OF_KIND[filter]) && view.counts[filter] === 0;
  const countOf = (filter: CaptureFilter) => (filter === "all" ? totalOf(view.counts) : isMissing(filter) ? CAPTURE_TEXT.notStored : view.counts[filter]);
  return (
    <div className="cap-chips" role="group" aria-label={CAPTURE_TEXT.filtersLabel}>
      {FILTERS.map((filter) => (
        <button key={filter} type="button" className="cap-chip" aria-pressed={filter === active} onClick={() => onPick(filter)}>
          {CAPTURE_TEXT.filters[filter]}
          <span className="cap-chip-count">{countOf(filter)}</span>
        </button>
      ))}
    </div>
  );
}

/** One honesty line per distinct reason (a stored submission names the same one for edits and commands). */
function Missing({ view }: { readonly view: CaptureView }) {
  const reasons = [...new Set(view.missing.map((missing) => missing.reason))];
  if (reasons.length === 0) return null;
  return (
    <div className="cap-missing">
      {reasons.map((reason) => (
        <p key={reason}>{reason}</p>
      ))}
    </div>
  );
}

/**
 * The Recent activity: filter chips with their counts and an info button, the honesty lines for
 * the streams that are missing, then the newest rows (time, a dot by kind, what happened, a muted
 * detail), with Show all.
 */
export function RecentActivity({ view }: { readonly view: CaptureView }) {
  const [filter, setFilter] = useState<CaptureFilter>("all");
  const [isAll, setAll] = useState(false);
  const [isInfoOpen, setInfoOpen] = useState(false);
  const rows = filterRows(view.events, filter);
  const shown = isAll ? rows : rows.slice(0, RECENT_ROWS);
  const isEmpty = totalOf(view.counts) === 0;
  return (
    <div className="cap-section">
      <h3 className="cap-label">{CAPTURE_TEXT.recent}</h3>
      <div className="cap-chip-row">
        <Chips view={view} active={filter} onPick={(next) => { setFilter(next); setAll(false); }} />
        <button type="button" className="cap-info" aria-label={CAPTURE_TEXT.infoLabel} aria-expanded={isInfoOpen} onClick={() => setInfoOpen(!isInfoOpen)}>
          <InfoIcon />
        </button>
      </div>
      {isInfoOpen ? <p className="cap-info-text">{CAPTURE_TEXT.info}</p> : null}
      <Missing view={view} />
      {shown.length === 0 ? (
        <p className="cap-empty">{isEmpty ? CAPTURE_TEXT.empty : CAPTURE_TEXT.emptyFilter}</p>
      ) : (
        <ol className="cap-rows">
          {shown.map((row) => (
            <li key={row.key} className="cap-row" data-kind={row.kind}>
              <time className="cap-time" dateTime={row.at} title={formatDateTime(row.at)}>{formatTime(row.at)}</time>
              <span className="cap-dot" aria-hidden="true" />
              <span className="cap-what">
                <span className="cap-title" title={row.title}>{row.title}</span>
                {row.detail === null ? null : <span className="cap-detail">{row.detail}</span>}
              </span>
            </li>
          ))}
        </ol>
      )}
      {rows.length > RECENT_ROWS ? (
        <button type="button" className="cap-more" onClick={() => setAll(!isAll)}>
          {isAll ? CAPTURE_TEXT.showFewer : CAPTURE_TEXT.showAll(rows.length)}
        </button>
      ) : null}
    </div>
  );
}
