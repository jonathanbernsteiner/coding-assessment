/** The review page's Timeline tab: what we store, as grouped entries with times, titles and details. */
import { describe, expect, it } from "vitest";
import { SAMPLE } from "./challenge.ts";
import { SHARED_REVIEWER } from "../lib/history/actor.ts";
import type { InviteEvent } from "../lib/history/events.ts";
import { TIMELINE_LABELS, timelineOf } from "../lib/history/timeline-view.ts";
import { buildInvite } from "../lib/invite/new-invite.ts";
import type { Invite } from "../lib/invite/schema.ts";
import { START } from "./helpers.ts";

const at = (minutes: number) => new Date(START.getTime() + minutes * 60_000).toISOString();
const invited = buildInvite({ name: "Ada Lovelace", email: "ada@example.com", challengeId: "library-loans" }, SAMPLE, START);
const { token } = invited;
const TAKE_ID = "00000000-0000-4000-8000-0000000000a1";

const submitted: Invite = {
  ...invited,
  state: {
    status: "submitted",
    startedAt: at(2),
    submittedAt: at(30),
    reason: "candidate",
    submission: null,
    collectionError: null,
    exploreStartedAt: null, questionSnapshot: null, reopen: null, walkthroughArchive: [],
    walkthrough: {
      status: "submitted",
      recordedAt: at(35),
      submittedAt: at(50),
      recordingDeletedAt: null,
      takes: [{ number: 1, clientId: TAKE_ID, startedAt: at(35), mimeTypes: { screen: "video/webm", camera: "video/webm" } }],
      questions: [
        { index: 0, take: 1, shownAtMs: 0, answerStartedAtMs: 20_000, endedAtMs: 132_000, endReason: "next" },
        { index: 1, take: 1, shownAtMs: 132_000, answerStartedAtMs: 152_000, endedAtMs: 212_000, endReason: "time_up" },
        { index: 2, take: 1, shownAtMs: 212_000, answerStartedAtMs: null, endedAtMs: null, endReason: null },
      ],
    },
  },
};

const event = <T extends InviteEvent["type"]>(type: T, minutes: number, extra: Partial<Extract<InviteEvent, { type: T }>> = {}): InviteEvent =>
  ({ token, type, key: type, at: at(minutes), actor: null, backfilled: false, ...extra }) as InviteEvent;

const events: readonly InviteEvent[] = [
  event("submitted", 30, { reason: "candidate" }),
  event("invited", 0, { actor: SHARED_REVIEWER }),
  event("workspace_booted", 1),
  event("first_entry", 2),
  event("walkthrough_started", 35),
  event("walkthrough_finished", 50),
  event("transcribed", 55),
  event("decision", 90, { decision: "advance", actor: SHARED_REVIEWER }),
  event("verdict", 80, { decision: "yes", note: "", isEdit: false, actor: SHARED_REVIEWER }),
];
const GIT_LOG = "9f8e7d6 Add the audit log\n1a2b3c4 Split the report\n436c545 starter\n";

describe("timelineOf", () => {
  const groups = timelineOf(submitted, events, GIT_LOG, null, "advance", SAMPLE.questions);
  const groupOf = (id: string) => groups.find((group) => group.id === id);
  const titles = (id: string) => groupOf(id)?.entries.map((entry) => entry.title) ?? [];

  it("puts the latest phase first: Review, Walkthrough, Work session, then Invitation at the bottom, leaving empty groups out", () => {
    expect(groups.map((group) => group.label)).toEqual([TIMELINE_LABELS.review, TIMELINE_LABELS.walkthrough, TIMELINE_LABELS.session, TIMELINE_LABELS.invitation]);
    expect(timelineOf(invited, [], null, null, "pending").map((group) => group.id)).toEqual([]);
  });

  it("ends with the invitation, by whoever invited, as a review step", () => {
    expect(groups.at(-1)?.entries.at(-1)).toMatchObject({ title: "Invited", detail: `By ${SHARED_REVIEWER.name}`, kind: "review", clock: "9:00 AM", isNewDay: false });
  });

  it("orders the work session newest first: the submit, the candidate's commits newest first, the opening, the start; the starter commit left out", () => {
    expect(titles("session")).toEqual(["Submitted", "Add the audit log", "Split the report", "Workspace opened", "Assessment started"]);
    expect(groupOf("session")?.entries[2]).toMatchObject({ at: null, clock: null, note: "1a2b3c4", kind: "candidate" });
  });

  it("says when the time limit submitted for the candidate", () => {
    const auto = timelineOf(submitted, [event("submitted", 30, { reason: "time_up" })], null, null, "pending");
    expect(auto.find((group) => group.id === "session")?.entries[0]).toMatchObject({ title: "Auto-submitted", detail: "The time limit ran out" });
  });

  it("lists each answered question newest first with its clock and how it ended, never one the candidate did not reach", () => {
    expect(titles("walkthrough")).toEqual(["Transcription done", "Walkthrough finished", "Question 2 answered", "Question 1 answered", "Walkthrough started"]);
    const entries = groupOf("walkthrough")?.entries ?? [];
    expect(entries[3]).toMatchObject({ clock: "9:35 AM", detail: SAMPLE.questions[0]?.text, note: "1:52 of 2:00 · moved on early" });
    expect(entries[2]).toMatchObject({ note: "1:00 of 1:30 · time up" });
  });

  it("takes an answer's length from the transcript record when there is one", () => {
    const answers = timelineOf(submitted, [], null, { questions: [{ question: 1, durationSeconds: 100 }] } as never, "pending", SAMPLE.questions).find((group) => group.id === "walkthrough")?.entries ?? [];
    expect(answers.find((entry) => entry.title === "Question 1 answered")?.note).toBe("1:40 of 2:00 · moved on early");
  });

  it("holds the review: the decision from its event, the notes and an old verdict by whom, and the current decision when no event was logged", () => {
    const note = event("verdict", 85, { key: "verdict:max:1", note: "Clean split", isEdit: false, actor: { id: "max", name: "Max" } });
    const review = timelineOf(submitted, [...events, note], null, null, "advance").find((group) => group.id === "review")?.entries ?? [];
    expect(review.map((entry) => [entry.title, entry.detail])).toEqual([
      ["Decision: Advance", `By ${SHARED_REVIEWER.name}`],
      ["Note added", "By Max"],
      ["Verdict: Yes", `By ${SHARED_REVIEWER.name}`],
    ]);
    expect(timelineOf(submitted, [], null, null, "reject").find((group) => group.id === "review")?.entries.map((entry) => entry.title)).toEqual(["Decision: Reject"]);
    expect(timelineOf(submitted, [], null, null, "pending").some((group) => group.id === "review")).toBe(false);
  });

  it("marks the date once per day, on the day's newest entry, across the groups", () => {
    const later = [...events, event("decision", 60 * 30, { key: "decision:2", decision: "reject", actor: SHARED_REVIEWER })];
    const flat = timelineOf(submitted, later, GIT_LOG, null, "reject").flatMap((group) => group.entries);
    expect(flat.filter((entry) => entry.isNewDay).map((entry) => entry.day)).toEqual(["Oct 24, 2026", "Oct 23, 2026"]);
    expect(flat[0]).toMatchObject({ title: "Decision: Reject", isNewDay: true });
  });

  it("holds what the panel's history list had: extensions, reminders, details changed, reopened or missing video, withdrawn", () => {
    const by = { actor: SHARED_REVIEWER };
    const extra = [
      event("deadline_extended", 5, { ...by, days: 3, reason: "Travelling", from: invited.deadline, to: "2026-11-03T07:59:59.000Z" }),
      event("reminded", 6, by),
      event("details_changed", 7, { ...by, from: { name: "Ada", email: "a@example.com" }, to: { name: "Ada Lovelace", email: "ada@example.com" } }),
      event("walkthrough_reopened", 70, { ...by, until: at(60 * 24 * 5), reason: "Camera failed", isEmailed: true }),
      event("missing_video_requested", 75, { ...by, until: at(60 * 24 * 5), reason: "No video", isEmailed: false }),
      event("withdrawn", 95, { ...by, reason: "Took another offer" }),
    ];
    const shown = timelineOf(submitted, extra, null, null, "pending");
    const titlesIn = (id: string) => shown.find((group) => group.id === id)?.entries.map((entry) => entry.title);
    expect(titlesIn("invitation")).toEqual(["Candidate details changed", "Reminder sent", "Deadline extended by 3 days"]);
    expect(shown.find((group) => group.id === "invitation")?.entries.at(-1)).toMatchObject({ detail: "New deadline Nov 2, 2026 at 11:59 PM PT", note: "Travelling", kind: "review" });
    expect(titlesIn("walkthrough")).toEqual(["Missing video requested", "Walkthrough reopened", "Question 2 answered", "Question 1 answered"]);
    expect(shown.find((group) => group.id === "review")?.entries[0]).toMatchObject({ title: "Marked as withdrawn", note: "Took another offer" });
  });

  it("puts the session's commits at their own dates with changed lines, files and hash, says where the times come from, and takes extra rows (the AI prompts)", () => {
    const commits = [
      { hash: "9f8e7d6", at: at(20), subject: "Add the audit log", added: 12, removed: 3, files: 2 },
      { hash: "1a2b3c4", at: at(10), subject: "Split the report", added: 1, removed: 0, files: 1 },
    ];
    const rows = [{ key: "prompt:1", at: at(15), title: "AI prompt · Claude Code", detail: "Explain the report", note: "42 chars" }];
    const shown = timelineOf(submitted, events, GIT_LOG, null, "advance", SAMPLE.questions, { commits, rows });
    const session = shown.find((group) => group.id === "session");
    expect(session?.label).toBe("SESSION");
    expect(session?.note).toBe("Commit times are each commit's own date, written by the candidate's git.");
    expect(session?.entries.map((entry) => [entry.title, entry.detail, entry.note])).toEqual([
      ["Submitted", "By the candidate", null],
      ["Add the audit log", "+12 / −3 · 2 files", "9f8e7d6"],
      ["AI prompt · Claude Code", "Explain the report", "42 chars"],
      ["Split the report", "+1 / −0 · 1 file", "1a2b3c4"],
      ["Workspace opened", "The clock started", null],
      ["Assessment started", "Files distributed to the candidate", null],
    ]);
    expect(session?.entries[1]?.clock).toBe("9:20 AM");
    expect(groupOf("session")?.note).toBeNull();
  });

  it("keeps git's order for commits made in the same second: the later one on top", () => {
    const commits = [
      { hash: "1246e65", at: at(20), subject: "Plan of attack in NOTES.md", added: 6, removed: 0, files: 1 },
      { hash: "f1563fa", at: at(20), subject: "Mark the two search indexes", added: 2, removed: 0, files: 2 },
    ];
    const session = timelineOf(submitted, events, GIT_LOG, null, "advance", SAMPLE.questions, { commits }).find((group) => group.id === "session");
    expect(session?.entries.map((entry) => entry.note).filter((note) => note !== null)).toEqual(["1246e65", "f1563fa"]);
  });
});
