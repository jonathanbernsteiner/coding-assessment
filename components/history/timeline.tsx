import type { ReactNode } from "react";
import type { TimelineEntry, TimelineGroup } from "../../lib/history/timeline-view.ts";
import { HISTORY_TEXT } from "./texts.ts";
import "./timeline.css";

function Entry({ entry }: { readonly entry: TimelineEntry }) {
  return (
    <li className="tl-entry" data-kind={entry.kind}>
      <div className="tl-when">
        {entry.isNewDay && entry.day !== null ? <span className="tl-day">{entry.day}</span> : null}
        {entry.clock === null ? null : <time className="tl-clock" dateTime={entry.at ?? undefined}>{entry.clock}</time>}
      </div>
      <span className="tl-dot" aria-hidden="true" />
      <div className="tl-body">
        <p className="tl-title">{entry.title}</p>
        {entry.detail === null ? null : <p className="tl-detail">{entry.detail}</p>}
        {entry.note === null ? null : <p className="tl-note">{entry.note}</p>}
      </div>
    </li>
  );
}

interface TimelineProps {
  readonly groups: readonly TimelineGroup[];
  /** Shown at the top of the SESSION group (Live activity, components/capture); at the top when there is no such group. */
  readonly sessionAside?: ReactNode;
}

/**
 * The review's Timeline tab: groups under uppercase labels, each entry with the time
 * at the left in mono (the date on the first entry of a day), a dot (accent for the team's steps,
 * muted for the candidate's), a title and a muted detail.
 */
export function Timeline({ groups, sessionAside = null }: TimelineProps) {
  const hasSession = groups.some((group) => group.id === "session");
  const aside = sessionAside === null ? null : <div className="tl-aside">{sessionAside}</div>;
  if (groups.length === 0) {
    return (
      <>
        {aside}
        <p className="tl-empty">{HISTORY_TEXT.empty}</p>
      </>
    );
  }
  return (
    <div className="tl" aria-label={HISTORY_TEXT.timeline}>
      {hasSession ? null : aside}
      {groups.map((group) => (
        <section key={group.id} className="tl-group" aria-label={group.label}>
          <h3 className="tl-label">{group.label}</h3>
          {group.note === null ? null : <p className="tl-group-note">{group.note}</p>}
          {group.id === "session" ? aside : null}
          <ol className="tl-list">
            {group.entries.map((entry) => (
              <Entry key={entry.key} entry={entry} />
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
