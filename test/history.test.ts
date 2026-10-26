/** The candidate history's pure parts and its local store: which events a change stands for, how they read. */
import { SAMPLE } from "./challenge.ts";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { SHARED_REVIEWER } from "../lib/history/actor.ts";
import { backfillEvents } from "../lib/history/backfill.ts";
import { eventsBetween, transcribedEvent } from "../lib/history/derive.ts";
import type { NewInviteEvent } from "../lib/history/events.ts";
import { historyEntries } from "../lib/history/timeline.ts";
import { buildInvite } from "../lib/invite/new-invite.ts";
import type { Invite } from "../lib/invite/schema.ts";
import { createJsonFileEventRepository } from "../lib/storage/json-file-event-repository.ts";
import type { TranscriptRecord } from "../lib/transcription/record.ts";
import { START } from "./helpers.ts";

const at = (minutes: number) => new Date(START.getTime() + minutes * 60_000).toISOString();
const invited = buildInvite({ name: "Ada Lovelace", email: "ada@example.com", challengeId: "library-loans" }, SAMPLE, START);
const types = (events: readonly NewInviteEvent[]) => events.map((event) => event.type);
const workspace = { sandboxId: "sbx-1", url: "https://sbx-1.example.test/", ssh: null };

const active = (bootedAt: string, startedAt: string | null): Invite => ({
  ...invited,
  version: invited.version + 2,
  state: { status: "active", startedAt, bootedAt, workspace, lastError: null },
});

const submitted = (reason: "candidate" | "time_up", walkthrough: Extract<Invite["state"], { status: "submitted" }>["walkthrough"] = null): Invite => ({
  ...invited,
  version: invited.version + 4,
  state: { status: "submitted", startedAt: at(2), submittedAt: at(30), reason, submission: null, collectionError: null, walkthrough, exploreStartedAt: null, questionSnapshot: null, reopen: null, walkthroughArchive: [] },
});

const walkthrough = (status: "recording" | "submitted") => ({
  status,
  recordedAt: at(31),
  submittedAt: status === "submitted" ? at(40) : null,
  takes: [],
  questions: [],
  recordingDeletedAt: null,
});

describe("events between two versions of an invite", () => {
  it("logs a new invite as invited, by whoever invited", () => {
    expect(eventsBetween(null, invited, SHARED_REVIEWER)).toEqual([{ token: invited.token, type: "invited", key: "invited", at: invited.createdAt, actor: SHARED_REVIEWER }]);
  });

  it("tells a first email from a resend, and keys each by when it went out", () => {
    const sent = { ...invited, version: 1, emailedAt: at(1) };
    const resent = { ...sent, version: 2, emailedAt: at(60) };
    expect(eventsBetween(invited, sent, SHARED_REVIEWER)).toMatchObject([{ type: "email_sent", key: `email:${at(1)}`, actor: SHARED_REVIEWER }]);
    expect(eventsBetween(sent, resent, SHARED_REVIEWER)).toMatchObject([{ type: "email_resent", key: `email:${at(60)}` }]);
    expect(eventsBetween(resent, { ...resent, version: 3 }, SHARED_REVIEWER)).toEqual([]);
  });

  it("records an extension with days, reason, who, and the old and new deadline", () => {
    const extended = { ...invited, version: 1, deadline: "2026-11-03T07:59:59.000Z", extension: { days: 3, reason: "Travelling", at: at(5) } };
    expect(eventsBetween(invited, extended, SHARED_REVIEWER)).toEqual([
      { token: invited.token, type: "deadline_extended", key: `extended:${at(5)}`, at: at(5), actor: SHARED_REVIEWER, days: 3, reason: "Travelling", from: invited.deadline, to: extended.deadline },
    ]);
  });

  it("records a removal once", () => {
    const removed = { ...invited, version: 1, removedAt: at(3) };
    expect(types(eventsBetween(invited, removed, SHARED_REVIEWER))).toEqual(["removed"]);
    expect(eventsBetween(removed, { ...removed, version: 2 }, SHARED_REVIEWER)).toEqual([]);
  });

  it("records each boot and the first entry, never with a team member as actor", () => {
    const booted = active(at(1), null);
    expect(eventsBetween(invited, booted, SHARED_REVIEWER)).toEqual([{ token: invited.token, type: "workspace_booted", key: `booted:${at(1)}`, at: at(1), actor: null }]);
    const entered = active(at(1), at(2));
    expect(eventsBetween(booted, entered, null)).toMatchObject([{ type: "first_entry", key: "first_entry", at: at(2) }]);
    const resetting: Invite = { ...entered, state: { status: "resetting", startedAt: at(2), since: at(9), previous: workspace } };
    expect(eventsBetween(entered, resetting, null)).toEqual([]);
    expect(eventsBetween(resetting, active(at(10), at(2)), null)).toMatchObject([{ type: "workspace_booted", key: `booted:${at(10)}` }]);
  });

  it("tells a manual submit from an automatic one", () => {
    const submitting: Invite = { ...active(at(1), at(2)), state: { status: "submitting", startedAt: at(2), bootedAt: at(1), since: at(30), reason: "time_up", workspace } };
    expect(eventsBetween(submitting, submitted("time_up"), null)).toEqual([{ token: invited.token, type: "submitted", key: "submitted", at: at(30), actor: null, reason: "time_up" }]);
    expect(eventsBetween(submitting, submitted("candidate"), null)).toMatchObject([{ reason: "candidate" }]);
  });

  it("records the walkthrough's start and finish once each", () => {
    const recording = submitted("candidate", walkthrough("recording"));
    expect(types(eventsBetween(submitted("candidate"), recording, null))).toEqual(["walkthrough_started"]);
    expect(eventsBetween(recording, { ...recording, version: recording.version + 1 }, null)).toEqual([]);
    expect(eventsBetween(recording, submitted("candidate", walkthrough("submitted")), null)).toMatchObject([{ type: "walkthrough_finished", at: at(40) }]);
  });
});

describe("backfill", () => {
  const record: TranscriptRecord = {
    token: invited.token,
    walkthroughVersion: "0123456789abcdef",
    runId: "00000000-0000-4000-8000-000000000001",
    status: "ready",
    startedAt: at(41),
    finishedAt: at(43),
    error: null,
    model: "whisper-1",
    questions: [],
  };

  it("rebuilds every fact a stored invite still shows, marked backfilled and with nobody as actor", () => {
    const stored = { ...submitted("time_up", walkthrough("submitted")), emailedAt: at(1), extension: { days: 2, reason: "Ill", at: at(4) } };
    const events = backfillEvents(stored, record);
    expect(types(events)).toEqual(["invited", "email_sent", "deadline_extended", "first_entry", "submitted", "walkthrough_started", "walkthrough_finished", "transcribed"]);
    expect(events.every((event) => event.backfilled === true && event.actor === null)).toBe(true);
    expect(events.find((event) => event.type === "deadline_extended")).toMatchObject({ from: null, to: stored.deadline });
  });

  it("counts only finished transcription runs", () => {
    expect(transcribedEvent({ ...record, status: "failed" })).toBeNull();
    expect(transcribedEvent(record)).toMatchObject({ type: "transcribed", key: `transcribed:${record.runId}`, at: at(43) });
  });
});

describe("history lines", () => {
  it("say what happened, by whom, with old and new deadline and the verdict note", () => {
    const events = [
      { token: invited.token, type: "submitted", key: "submitted", at: at(30), actor: null, reason: "time_up", backfilled: false },
      { token: invited.token, type: "invited", key: "invited", at: at(0), actor: SHARED_REVIEWER, backfilled: false },
      { token: invited.token, type: "deadline_extended", key: "extended", at: at(5), actor: SHARED_REVIEWER, days: 1, reason: "Flight", from: invited.deadline, to: "2026-11-01T06:59:59.000Z", backfilled: false },
      { token: invited.token, type: "verdict", key: "verdict:reviewer:2", at: at(50), actor: SHARED_REVIEWER, decision: "no", note: "Missed the race", isEdit: true, backfilled: false },
      { token: invited.token, type: "first_entry", key: "first_entry", at: at(2), actor: null, backfilled: true },
    ] as const;
    expect(historyEntries(events).map(({ title, by, detail, isBackfilled }) => ({ title, by, detail, isBackfilled }))).toEqual([
      { title: "Invited", by: "Reviewer", detail: null, isBackfilled: false },
      { title: "Entered the workspace, the clock started", by: null, detail: null, isBackfilled: true },
      { title: "Deadline extended by 1 day", by: "Reviewer", detail: "Oct 30, 2026 at 11:59 PM PT → Oct 31, 2026 at 11:59 PM PT. Reason: Flight", isBackfilled: false },
      { title: "Submitted automatically, time ran out", by: null, detail: null, isBackfilled: false },
      { title: "Verdict changed to No", by: "Reviewer", detail: "Missed the race", isBackfilled: false },
    ]);
    expect(historyEntries(events)[0]?.when).toBe("Oct 23, 2026, 9:00 AM PT");
  });
});

describe("local history store", () => {
  let dir = "";
  afterEach(() => rm(dir, { recursive: true, force: true }));

  it("only ever adds lines, keeps one event per key, and lists oldest first", async () => {
    dir = await mkdtemp(join(tmpdir(), "history-"));
    const events = createJsonFileEventRepository(dir);
    const later = { token: invited.token, type: "removed", key: "removed", at: at(9), actor: SHARED_REVIEWER } as const;
    const first = { token: invited.token, type: "invited", key: "invited", at: at(0), actor: null } as const;
    expect(await events.append([later, later])).toBe(1);
    expect(await events.append([first, { ...later, at: at(99) }])).toBe(1);
    expect((await events.listByToken(invited.token)).map((event) => [event.key, event.at])).toEqual([
      ["invited", at(0)],
      ["removed", at(9)],
    ]);
    const lines = (await readFile(join(dir, "events", `${invited.token}.jsonl`), "utf8")).trim().split("\n");
    expect(lines.map((line) => JSON.parse(line).key)).toEqual(["removed", "invited"]);
    expect(await events.append([])).toBe(0);
    expect(await events.listByToken("0".repeat(64))).toEqual([]);
    await expect(events.append([{ ...first, key: "" }])).rejects.toThrow();
    await expect(events.listByToken("../etc")).rejects.toThrow(/64 hex/);
  });
});
