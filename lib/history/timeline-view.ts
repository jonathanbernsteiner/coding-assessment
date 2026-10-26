/**
 * The review page's Timeline tab: what we store about one candidate as a
 * vertical list in four groups, newest on top: REVIEW
 * (the decision, the notes, a withdrawal), WALKTHROUGH (the recording, each answer, the transcription),
 * SESSION (the start, every commit with its changed lines, files and hash, the
 * submit; AI prompt rows join through `SessionExtras.rows`) and INVITATION (the team's steps before the
 * start), and inside each group the newest entry first. It holds the whole candidate history (the
 * Feedback panel's History list is cut). No edit events: we do not stream the editor. Pure.
 */
import type { ChallengeQuestion } from "../challenges/schema.ts";
import type { DecisionKey } from "../decisions/schema.ts";
import { DECISION_LABELS } from "../decisions/texts.ts";
import { formatDate, formatTime } from "../format/dates.ts";
import { formatDeadline } from "../invite/deadline.ts";
import { hasStatus, type Invite } from "../invite/schema.ts";
import { commitsOf } from "../review/overview-stats.ts";
import type { TranscriptRecord } from "../transcription/record.ts";
import { formatTimestamp } from "../transcription/timestamps.ts";
import { noteTitle } from "./timeline.ts";
import type { SessionCommit } from "../review/commit-log.ts";
import type { AskedQuestion, EndReason, Walkthrough } from "../walkthrough/schema.ts";
import { byTime, type InviteEvent } from "./events.ts";

/** candidate: what the candidate or the system did (a muted dot). review: the team's step (an accent dot). */
export type TimelineKind = "candidate" | "review";
/** In display order: the latest phase first. */
const TIMELINE_GROUPS = ["review", "walkthrough", "session", "invitation"] as const;
export type TimelineGroupId = (typeof TIMELINE_GROUPS)[number];

export interface TimelineEntry {
  readonly key: string;
  /** Null for a commit: the stored log has no times. */
  readonly at: string | null;
  /** "Oct 6, 2026", shown on the first entry of a day. */
  readonly day: string | null;
  /** "1:24 PM" */
  readonly clock: string | null;
  readonly isNewDay: boolean;
  readonly title: string;
  readonly detail: string | null;
  /** A small mono line under the detail: a hash, "1:52 of 2:00 · moved on early". */
  readonly note: string | null;
  readonly kind: TimelineKind;
}

export interface TimelineGroup {
  readonly id: TimelineGroupId;
  readonly label: string;
  /** One muted line under the label: where the session's commit times come from. */
  readonly note: string | null;
  readonly entries: readonly TimelineEntry[];
}

export const TIMELINE_LABELS: Readonly<Record<TimelineGroupId, string>> = { invitation: "INVITATION", session: "SESSION", walkthrough: "WALKTHROUGH", review: "REVIEW" };

/** A row another source adds to the SESSION group (the AI prompts): when, what, and a muted detail and note. */
export interface SessionRow {
  readonly key: string;
  readonly at: string;
  readonly title: string;
  readonly detail: string | null;
  readonly note: string | null;
}

export interface SessionExtras {
  /** The session's commits with their own dates (lib/review/commit-log.ts); null or left out: the oneline log's, undated. */
  readonly commits?: readonly SessionCommit[] | null;
  readonly rows?: readonly SessionRow[];
}

const TIMELINE_TEXT = {
  invited: "Invited",
  emailSent: "Invitation email sent",
  emailResent: "Invitation email resent",
  linkCopied: "Invite link copied",
  extended: (days: number) => `Deadline extended by ${days} day${days === 1 ? "" : "s"}`,
  newDeadline: (deadline: string) => `New deadline ${deadline}`,
  removed: "Removed",
  reminded: "Reminder sent",
  uploaded: "Uploaded, awaiting invite",
  detailsChanged: "Candidate details changed",
  withdrawn: "Marked as withdrawn",
  missingVideo: "Missing video requested",
  started: "Assessment started",
  startedDetail: "Files distributed to the candidate",
  opened: "Workspace opened",
  openedDetail: "The clock started",
  submitted: "Submitted",
  submittedDetail: "By the candidate",
  autoSubmitted: "Auto-submitted",
  autoSubmittedDetail: "The time limit ran out",
  commitDetail: (commit: SessionCommit) => `+${commit.added} / −${commit.removed} · ${commit.files} file${commit.files === 1 ? "" : "s"}`,
  commitTimes: "Commit times are each commit's own date, written by the candidate's git.",
  walkthroughStarted: "Walkthrough started",
  walkthroughFinished: "Walkthrough finished",
  walkthroughReopened: "Walkthrough reopened",
  question: (number: number) => `Question ${number} answered`,
  transcribed: "Transcription done",
  decision: (label: string) => `Decision: ${label}`,
  by: (name: string) => `By ${name}`,
  endings: { next: "moved on early", time_up: "time up", previous: "went back", interrupted: "recording interrupted" } satisfies Readonly<Record<EndReason, string>>,
} as const;

const MS_PER_SECOND = 1_000;

type Draft = Omit<TimelineEntry, "day" | "clock" | "isNewDay"> & { readonly group: TimelineGroupId };

const draft = (group: TimelineGroupId, key: string, at: string | null, kind: TimelineKind, title: string, detail: string | null = null, note: string | null = null): Draft => ({
  group,
  key,
  at,
  kind,
  title,
  detail,
  note,
});

const byName = (event: InviteEvent) => (event.actor === null ? null : TIMELINE_TEXT.by(event.actor.name));

/** The entry an event stands for; null for events the timeline does not show (a generated feedback draft: the feature is cut). */
function entryOf(event: InviteEvent): Draft | null {
  const key = `event:${event.key}`;
  switch (event.type) {
    case "invited":
      return draft("invitation", key, event.at, "review", TIMELINE_TEXT.invited, byName(event));
    case "email_sent":
      return draft("invitation", key, event.at, "review", TIMELINE_TEXT.emailSent, byName(event));
    case "email_resent":
      return draft("invitation", key, event.at, "review", TIMELINE_TEXT.emailResent, byName(event));
    case "link_copied":
      return draft("invitation", key, event.at, "review", TIMELINE_TEXT.linkCopied, byName(event));
    case "deadline_extended":
      return draft("invitation", key, event.at, "review", TIMELINE_TEXT.extended(event.days), TIMELINE_TEXT.newDeadline(formatDeadline(new Date(event.to))), event.reason);
    case "removed":
      return draft("invitation", key, event.at, "review", TIMELINE_TEXT.removed, byName(event));
    case "reminded":
      return draft("invitation", key, event.at, "review", TIMELINE_TEXT.reminded, byName(event));
    case "uploaded":
      return draft("invitation", key, event.at, "review", TIMELINE_TEXT.uploaded, byName(event));
    case "details_changed":
      return draft("invitation", key, event.at, "review", TIMELINE_TEXT.detailsChanged, byName(event));
    case "workspace_booted":
      return draft("session", key, event.at, "candidate", TIMELINE_TEXT.started, TIMELINE_TEXT.startedDetail);
    case "first_entry":
      return draft("session", key, event.at, "candidate", TIMELINE_TEXT.opened, TIMELINE_TEXT.openedDetail);
    case "submitted":
      return event.reason === "time_up"
        ? draft("session", key, event.at, "candidate", TIMELINE_TEXT.autoSubmitted, TIMELINE_TEXT.autoSubmittedDetail)
        : draft("session", key, event.at, "candidate", TIMELINE_TEXT.submitted, TIMELINE_TEXT.submittedDetail);
    case "walkthrough_started":
      return draft("walkthrough", key, event.at, "candidate", TIMELINE_TEXT.walkthroughStarted);
    case "walkthrough_finished":
      return draft("walkthrough", key, event.at, "candidate", TIMELINE_TEXT.walkthroughFinished);
    case "transcribed":
      return draft("walkthrough", key, event.at, "candidate", TIMELINE_TEXT.transcribed);
    case "walkthrough_reopened":
      return draft("walkthrough", key, event.at, "review", TIMELINE_TEXT.walkthroughReopened, byName(event), event.reason);
    case "missing_video_requested":
      return draft("walkthrough", key, event.at, "review", TIMELINE_TEXT.missingVideo, byName(event), event.reason);
    case "decision":
      return draft("review", key, event.at, "review", TIMELINE_TEXT.decision(DECISION_LABELS[event.decision]), byName(event));
    case "verdict":
      return draft("review", key, event.at, "review", noteTitle(event), byName(event));
    case "withdrawn":
      return draft("review", key, event.at, "review", TIMELINE_TEXT.withdrawn, byName(event), event.reason);
    default:
      return null;
  }
}

const addMs = (iso: string, ms: number) => new Date(Date.parse(iso) + ms).toISOString();

/** "1:52 of 2:00 · moved on early": how long the answer ran of the time allowed, and how it ended. */
function answerNote(asked: AskedQuestion, allowedSeconds: number | undefined, durationSeconds: number | null): string {
  const ran = durationSeconds ?? (asked.endedAtMs === null || asked.answerStartedAtMs === null ? null : (asked.endedAtMs - asked.answerStartedAtMs) / MS_PER_SECOND);
  const length = ran === null ? "?" : formatTimestamp(ran);
  const allowed = allowedSeconds === undefined ? null : formatTimestamp(allowedSeconds);
  const time = allowed === null ? length : `${length} of ${allowed}`;
  return asked.endReason === null ? time : `${time} · ${TIMELINE_TEXT.endings[asked.endReason]}`;
}

/** One entry per answered question, at the moment the answer started on its take's clock. */
function questionEntries(walkthrough: Walkthrough, questions: readonly ChallengeQuestion[], transcript: TranscriptRecord | null): readonly Draft[] {
  const takes = new Map(walkthrough.takes.map((take) => [take.number, take.startedAt]));
  return walkthrough.questions.flatMap((asked, position) => {
    const startedAt = takes.get(asked.take);
    if (asked.answerStartedAtMs === null || startedAt === undefined) return [];
    const number = asked.index + 1;
    const duration = transcript?.questions.find((answer) => answer.question === number)?.durationSeconds ?? null;
    const at = addMs(startedAt, asked.answerStartedAtMs);
    return [draft("walkthrough", `question:${position}`, at, "candidate", TIMELINE_TEXT.question(number), questions[asked.index]?.text ?? null, answerNote(asked, questions[asked.index]?.answerSeconds, duration))];
  });
}

/**
 * The session's commits, oldest first: with their own date and changed lines when the commit log was stored, else the
 * oneline log's, undated. Git lists the newest first; turned around, commits made in the same second keep their order.
 */
function commitEntries(gitLog: string | null, commits: readonly SessionCommit[] | null): readonly Draft[] {
  if (commits !== null) return commits.toReversed().map((commit) => draft("session", `commit:${commit.hash}`, commit.at, "candidate", commit.subject, TIMELINE_TEXT.commitDetail(commit), commit.hash));
  return commitsOf(gitLog).map((commit) => draft("session", `commit:${commit.hash}`, null, "candidate", commit.subject, null, commit.hash));
}

const sessionRowEntries = (rows: readonly SessionRow[]): readonly Draft[] => rows.map((row) => draft("session", `row:${row.key}`, row.at, "candidate", row.title, row.detail, row.note));

const timeOf = (entry: Draft) => (entry.at === null ? Number.POSITIVE_INFINITY : Date.parse(entry.at));

/** Dated entries by time, oldest first; the commits (undated) sit between the workspace opening and the submit. */
function orderWork(entries: readonly Draft[]): readonly Draft[] {
  const dated = entries.filter((entry) => entry.at !== null).toSorted((a, b) => timeOf(a) - timeOf(b));
  const commits = entries.filter((entry) => entry.at === null);
  const submitIndex = dated.findIndex((entry) => entry.key === "event:submitted");
  const before = submitIndex === -1 ? dated : dated.slice(0, submitIndex);
  const after = submitIndex === -1 ? [] : dated.slice(submitIndex);
  return [...before, ...commits, ...after];
}

/** Every entry in display order, days marked where they change. */
function withDays(entries: readonly Draft[]): readonly TimelineEntry[] {
  return entries.reduce<readonly TimelineEntry[]>((done, entry) => {
    const lastDay = done.findLast((previous) => previous.day !== null)?.day ?? null;
    const day = entry.at === null ? null : formatDate(entry.at);
    const clock = entry.at === null ? null : formatTime(entry.at);
    const { group: _group, ...rest } = entry;
    return [...done, { ...rest, day, clock, isNewDay: day !== null && day !== lastDay }];
  }, []);
}

/**
 * The timeline of one candidate: `events` are their history, `gitLog` the stored `git log --oneline`,
 * `transcript` the answer clips' record (for each answer's length), `decision` the team's current
 * decision (shown when no decision event was logged), `questions` the challenge's, for their texts.
 */
export function timelineOf(
  invite: Invite,
  events: readonly InviteEvent[],
  gitLog: string | null,
  transcript: TranscriptRecord | null,
  decision: DecisionKey,
  questions: readonly ChallengeQuestion[] = [],
  session: SessionExtras = {},
): readonly TimelineGroup[] {
  const commits = session.commits ?? null;
  const fromEvents = events.toSorted(byTime).flatMap((event) => {
    const entry = entryOf(event);
    return entry === null ? [] : [entry];
  });
  const walkthrough = hasStatus(invite, "submitted") ? invite.state.walkthrough : null;
  const hasDecisionEvent = events.some((event) => event.type === "decision");
  const fallbackDecision = hasDecisionEvent || decision === "pending" ? [] : [draft("review", "decision:current", null, "review", TIMELINE_TEXT.decision(DECISION_LABELS[decision]))];
  const all = [...fromEvents, ...commitEntries(gitLog, commits), ...sessionRowEntries(session.rows ?? []), ...(walkthrough === null ? [] : questionEntries(walkthrough, questions, transcript)), ...fallbackDecision];
  const grouped = TIMELINE_GROUPS.map((id) => {
    const own = all.filter((entry) => entry.group === id);
    const oldestFirst = id === "session" ? orderWork(own) : own.toSorted((a, b) => timeOf(a) - timeOf(b));
    const note = id === "session" && commits !== null && commits.length > 0 ? TIMELINE_TEXT.commitTimes : null;
    return { id, label: TIMELINE_LABELS[id], note, entries: oldestFirst.toReversed() };
  }).filter((group) => group.entries.length > 0);
  // Days run across the groups: the date shows once per day down the whole list, on the day's newest entry.
  const flat = withDays(grouped.flatMap((group) => group.entries));
  return grouped.reduce<{ readonly groups: readonly TimelineGroup[]; readonly offset: number }>(
    ({ groups, offset }, group) => ({ groups: [...groups, { ...group, entries: flat.slice(offset, offset + group.entries.length) }], offset: offset + group.entries.length }),
    { groups: [], offset: 0 },
  ).groups;
}
