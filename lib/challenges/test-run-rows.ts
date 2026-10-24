/** The "Your runs" table of the Test runs tab (ref 27): one row per test run of the signed-in reviewer. Pure. */
import { type BoardStatus, boardStatusOf } from "../admin/status.ts";
import { DEADLINE_TIME_ZONE } from "../invite/deadline.ts";
import { hasStatus, type Invite } from "../invite/schema.ts";
import { reviewIdFor } from "../review/identity.ts";
import type { TranscriptRecord } from "../transcription/record.ts";

export interface TestRunRow {
  readonly token: string;
  readonly version: number;
  readonly name: string;
  readonly status: BoardStatus;
  /** "Oct 23, 2026, 2:02 PM" */
  readonly date: string;
  /** What the date is: "Submitted", "Started" or "Created". */
  readonly dateLabel: string;
  /** The review page once the run started; null before. */
  readonly reportHref: string | null;
}

const DATE_FORMAT = new Intl.DateTimeFormat("en-US", { timeZone: DEADLINE_TIME_ZONE, month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
export const formatRunDate = (iso: string) => DATE_FORMAT.format(new Date(iso));

export const RUN_DATE_LABELS = { submitted: "Submitted", started: "Started", created: "Created" } as const;

function activityOf(invite: Invite): { readonly at: string; readonly label: string } {
  if (hasStatus(invite, "submitted")) return { at: invite.state.submittedAt, label: RUN_DATE_LABELS.submitted };
  if (hasStatus(invite, "active", "resetting", "submitting") && invite.state.startedAt !== null) return { at: invite.state.startedAt, label: RUN_DATE_LABELS.started };
  return { at: invite.createdAt, label: RUN_DATE_LABELS.created };
}

/** Named "<reviewer> #n" in the order they were made; the newest first in the table. */
export function testRunRows(runs: readonly Invite[], records: readonly TranscriptRecord[], now: Date): readonly TestRunRow[] {
  const byToken = new Map(records.map((record) => [record.token, record]));
  return runs
    .toSorted((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .map((invite) => {
      const activity = activityOf(invite);
      return {
        token: invite.token,
        version: invite.version,
        name: invite.name,
        status: boardStatusOf(invite, byToken.get(invite.token) ?? null, now),
        date: formatRunDate(activity.at),
        dateLabel: activity.label,
        reportHref: hasStatus(invite, "invited") ? null : `/r/${reviewIdFor(invite.token)}`,
      };
    });
}

/** The next run's name for a reviewer: "Jordan Blake #3" after two runs of theirs. */
export function nextRunName(runnerName: string, existing: readonly Invite[]): string {
  return `${runnerName} #${existing.length + 1}`;
}
