/** The candidate history as lines to read: what happened, when, by whom. Pure. */
import { DECISION_LABELS } from "../decisions/schema.ts";
import { formatDeadline } from "../invite/deadline.ts";
import { VERDICT_LABELS } from "../verdicts/schema.ts";
import { formatSubmitted } from "../walkthrough/submitted.ts";
import { byTime, type InviteEvent, type InviteEventType } from "./events.ts";

export interface HistoryEntry {
  readonly key: string;
  readonly type: InviteEventType;
  readonly at: string;
  /** "Oct 23, 2026 at 2:45 PM PDT" */
  readonly when: string;
  readonly title: string;
  readonly detail: string | null;
  /** The team member who did it; null for the candidate and the system. */
  readonly by: string | null;
  /** Rebuilt from stored timestamps after the fact. */
  readonly isBackfilled: boolean;
}

interface Line {
  readonly title: string;
  readonly detail: string | null;
}

const deadline = (iso: string) => formatDeadline(new Date(iso));
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

function extensionLine(event: Extract<InviteEvent, { type: "deadline_extended" }>): Line {
  const dates = event.from === null ? `New deadline ${deadline(event.to)}.` : `${deadline(event.from)} → ${deadline(event.to)}.`;
  return { title: `Deadline extended by ${plural(event.days, "day")}`, detail: `${dates} Reason: ${event.reason}` };
}

const SIMPLE_TITLES = {
  invited: "Invited",
  email_sent: "Invitation email sent",
  email_resent: "Invitation email resent",
  link_copied: "Invite link copied",
  removed: "Removed",
  workspace_booted: "Workspace booted",
  first_entry: "Entered the workspace, the clock started",
  walkthrough_started: "Walkthrough started",
  walkthrough_finished: "Walkthrough finished",
  transcribed: "Answers transcribed",
} as const satisfies Partial<Record<InviteEventType, string>>;

function lineOf(event: InviteEvent): Line {
  switch (event.type) {
    case "deadline_extended":
      return extensionLine(event);
    case "submitted":
      return { title: event.reason === "time_up" ? "Submitted automatically, time ran out" : "Submitted by the candidate", detail: null };
    case "decision":
      return { title: `Decision: ${DECISION_LABELS[event.decision]}`, detail: null };
    case "verdict":
      return { title: `${event.isEdit ? "Verdict changed to" : "Verdict:"} ${VERDICT_LABELS[event.decision]}`, detail: event.note === "" ? null : event.note };
    default:
      return { title: SIMPLE_TITLES[event.type], detail: null };
  }
}

/** Oldest first. */
export function historyEntries(events: readonly InviteEvent[]): readonly HistoryEntry[] {
  return events.toSorted(byTime).map((event) => ({
    key: event.key,
    type: event.type,
    at: event.at,
    when: formatSubmitted(new Date(event.at)),
    ...lineOf(event),
    by: event.actor?.name ?? null,
    isBackfilled: event.backfilled,
  }));
}
