import { type CaptureDay, type CaptureStream, HOURS_PER_DAY } from "../../lib/capture/schema.ts";
import { CAPTURE_TEXT, hourLabel } from "./texts.ts";

const TOTALS = ["hours", "commits", "prompts", "edits"] as const;
const HOURS = Array.from({ length: HOURS_PER_DAY }, (_, hour) => hour);

/**
 * The activity map: a row per day (PT) with 24 hour cells shaded by how much happened, then the
 * day's active hours, commits, prompts and edits in mono; "—" for a stream nothing was stored for.
 */
export function ActivityMap({ days, missing }: { readonly days: readonly CaptureDay[]; readonly missing: readonly CaptureStream[] }) {
  const isMissing = (total: (typeof TOTALS)[number]) => total !== "hours" && missing.includes(total);
  return (
    <div className="cap-section">
      <h3 className="cap-label">{CAPTURE_TEXT.map}</h3>
      <div className="cap-map-scroll">
        <table className="cap-map">
          <thead>
            <tr>
              <th scope="col" className="cap-zone">{CAPTURE_TEXT.zone}</th>
              <th scope="col" className="cap-ticks">
                {CAPTURE_TEXT.hourTicks.map((tick) => (
                  <span key={tick}>{tick}</span>
                ))}
              </th>
              {TOTALS.map((total) => (
                <th key={total} scope="col" className="cap-total" title={CAPTURE_TEXT.totalsHint[total]}>
                  {CAPTURE_TEXT.totals[total]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {days.map((day) => (
              <tr key={day.key}>
                <th scope="row" className="cap-day">{day.label}</th>
                <td>
                  <span className="cap-cells">
                    {HOURS.map((hour) => (
                      <span key={hour} className="cap-cell" data-level={day.levels[hour] ?? 0} title={CAPTURE_TEXT.cell(day.label, hourLabel(hour), day.counts[hour] ?? 0)} />
                    ))}
                  </span>
                </td>
                {TOTALS.map((total) =>
                  isMissing(total) ? (
                    <td key={total} className="cap-total" title={CAPTURE_TEXT.notStoredHint}>{CAPTURE_TEXT.notStored}</td>
                  ) : (
                    <td key={total} className="cap-total">{day[total]}</td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
