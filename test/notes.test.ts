/** Notes: one per reviewer, editable by its author only; old verdict rows read as notes. */
import { CHALLENGE_SEEDS } from "../lib/challenges/registry.ts";
import { afterEach, describe, expect, it } from "vitest";
import { boardOf } from "../lib/admin/board.ts";
import { reviewersOf } from "../lib/submissions/reviewers.ts";
import { historyEntries } from "../lib/history/timeline.ts";
import { createLocalStores } from "../lib/storage/stores.ts";
import { submissionListRows } from "../lib/submissions/row.ts";
import type { VerdictRepository } from "../lib/storage/verdict-repository.ts";
import { nextNote, NoteError } from "../lib/verdicts/rules.ts";
import { isKeptNote, noteFormSchema, type Verdict, verdictSchema } from "../lib/verdicts/schema.ts";
import { NOTE_MESSAGES } from "../lib/verdicts/texts.ts";
import { type NoteDeps, saveNote } from "../lib/verdicts/service.ts";
import { noteViews } from "../lib/verdicts/view.ts";
import { createTestContext, START, type TestContext } from "./helpers.ts";
import { ORIGIN } from "./mail-helpers.ts";
import { submittedInvite } from "./transcription-helpers.ts";

const MAX = { id: "max", name: "Max Reviewer" };
const ISAAC = { id: "isaac", name: "Isaac Newton" };
const MINUTE_MS = 60_000;
const TOKEN = "a".repeat(64);

const noteBy = (reviewer: typeof MAX, note: string, at: Date = START): Verdict => nextNote(null, { note }, reviewer, TOKEN, at);
/** A row saved by an older version, when the panel asked for Yes or No. */
const oldVerdict = (reviewer: typeof MAX, decision: "yes" | "no", note: string): Verdict => ({ token: TOKEN, reviewer, decision, note, createdAt: START.toISOString(), updatedAt: START.toISOString(), version: 1 });

describe("the note box", () => {
  it("trims the text, caps its length, and takes an empty box (it deletes the note)", () => {
    expect(noteFormSchema.parse({ note: "   " })).toEqual({ note: "" });
    expect(noteFormSchema.safeParse({}).error?.issues[0]?.message).toBe(NOTE_MESSAGES.empty);
    expect(noteFormSchema.parse({ note: " Clean split of the indexes \n" })).toEqual({ note: "Clean split of the indexes" });
    expect(noteFormSchema.safeParse({ note: "x".repeat(4_001) }).success).toBe(false);
  });

  it("stores a note without a Yes or No, and still reads the rows saved by an older version", () => {
    expect(verdictSchema.parse(noteBy(MAX, "Good"))).not.toHaveProperty("decision");
    expect(verdictSchema.parse(oldVerdict(MAX, "yes", ""))).toMatchObject({ decision: "yes", note: "" });
  });
});

describe("note rules", () => {
  it("starts at version 1 and raises it on every change by its author, keeping when it was first written", () => {
    const first = noteBy(MAX, "First look");
    expect(first).toMatchObject({ reviewer: MAX, note: "First look", version: 1, createdAt: START.toISOString(), updatedAt: START.toISOString() });
    const later = new Date(START.getTime() + MINUTE_MS);
    expect(nextNote(first, { note: "Second look" }, MAX, TOKEN, later)).toMatchObject({ note: "Second look", version: 2, createdAt: first.createdAt, updatedAt: later.toISOString() });
  });

  it("keeps an old row's Yes or No when its author edits the text", () => {
    const edited = nextNote(oldVerdict(MAX, "no", "Missed the race"), { note: "Missed the race, fixed it in the walkthrough" }, MAX, TOKEN, START);
    expect(edited).toMatchObject({ decision: "no", note: "Missed the race, fixed it in the walkthrough", version: 2 });
  });

  it("refuses a change by anyone but its author", () => {
    expect(() => nextNote(noteBy(MAX, "Mine"), { note: "Nope" }, ISAAC, TOKEN, START)).toThrow(new NoteError(NOTE_MESSAGES.notYours));
  });

  it("lists every note newest first with initials, the short time, whether it is mine and edited, and an old verdict beside its text", () => {
    const edited = nextNote(noteBy(MAX, "Clean code"), { note: "Clean code, good tests" }, MAX, TOKEN, new Date(START.getTime() + 2 * MINUTE_MS));
    const views = noteViews([oldVerdict(ISAAC, "no", "Slow"), edited], MAX);
    expect(views.map(({ name, initials, text, isMine, isEdited, when, earlierVerdict }) => ({ name, initials, text, isMine, isEdited, when, earlierVerdict }))).toEqual([
      { name: "Max Reviewer", initials: "MR", text: "Clean code, good tests", isMine: true, isEdited: true, when: "Oct 23, 2026, 9:02 AM PT", earlierVerdict: null },
      { name: "Isaac Newton", initials: "IN", text: "Slow", isMine: false, isEdited: false, when: "Oct 23, 2026, 9:00 AM PT", earlierVerdict: "No" },
    ]);
  });
});

describe("deleting a note", () => {
  it("empties the reviewer's own note, an old Yes or No with it, and drops it from every list; an empty box without a note writes nothing", () => {
    const later = new Date(START.getTime() + MINUTE_MS);
    const cleared = nextNote(oldVerdict(MAX, "no", "Missed the race"), { note: "" }, MAX, TOKEN, later);
    expect(cleared).toMatchObject({ note: "", version: 2 });
    expect(cleared).not.toHaveProperty("decision");
    expect([isKeptNote(cleared), isKeptNote(oldVerdict(ISAAC, "yes", "")), isKeptNote(noteBy(ISAAC, "Fine"))]).toEqual([false, true, true]);
    expect(noteViews([cleared, noteBy(ISAAC, "Fine")], MAX).map((view) => view.name)).toEqual(["Isaac Newton"]);
    expect(() => nextNote(null, { note: "" }, MAX, TOKEN, START)).toThrow(new NoteError(NOTE_MESSAGES.empty));
    expect(() => nextNote(cleared, { note: "" }, MAX, TOKEN, later)).toThrow(new NoteError(NOTE_MESSAGES.empty));
    expect(nextNote(cleared, { note: "Back again" }, MAX, TOKEN, later)).toMatchObject({ note: "Back again", version: 3, createdAt: later.toISOString() });
  });
});

describe("note avatars", () => {
  it("show the member's display name when they chose one, else the initials of the name", () => {
    const views = noteViews([noteBy(MAX, "Good"), noteBy(ISAAC, "Fine", new Date(START.getTime() - MINUTE_MS))], null, new Map([[MAX.id, "Mx"]]));
    expect(views.map((view) => view.initials)).toEqual(["Mx", "IN"]);
  });
});

describe("saving notes", () => {
  let ctx: TestContext;
  afterEach(() => ctx.cleanup());

  const depsOf = (overrides: Partial<NoteDeps> = {}): NoteDeps => {
    const stores = createLocalStores(ctx.dataDir);
    return { invites: stores.invites, verdicts: stores.verdicts, events: stores.events, now: ctx.clock.now, ...overrides };
  };

  it("keeps one note per reviewer, lets each change their own, and logs every save to the history", async () => {
    ctx = await createTestContext();
    const token = await submittedInvite(ctx, 0);
    await saveNote(depsOf(), token, MAX, { note: "Good plan" });
    await saveNote(depsOf(), token, ISAAC, { note: "Missed the race" });
    ctx.clock.advance(MINUTE_MS);
    await saveNote(depsOf(), token, MAX, { note: "Good plan, weak tests" });

    const stored = await depsOf().verdicts.listByToken(token);
    expect(stored.map(({ reviewer, decision, note, version }) => [reviewer.name, decision, note, version])).toEqual([
      ["Max Reviewer", undefined, "Good plan, weak tests", 2],
      ["Isaac Newton", undefined, "Missed the race", 1],
    ]);
    const lines = historyEntries(await depsOf().events.listByToken(token)).filter((entry) => entry.type === "verdict");
    expect(lines.map(({ title, by, detail }) => [title, by, detail])).toEqual([
      ["Note added", "Max Reviewer", "Good plan"],
      ["Note added", "Isaac Newton", "Missed the race"],
      ["Note edited", "Max Reviewer", "Good plan, weak tests"],
    ]);
    ctx.clock.advance(MINUTE_MS);
    await saveNote(depsOf(), token, MAX, { note: "" });
    const last = historyEntries(await depsOf().events.listByToken(token)).at(-1);
    expect([last?.title, last?.by]).toEqual(["Note deleted", "Max Reviewer"]);
    expect((await depsOf().verdicts.listByToken(token)).filter(isKeptNote).map((note) => note.reviewer.name)).toEqual(["Isaac Newton"]);
  });

  it("refuses before the submit, for unknown and removed candidates", async () => {
    ctx = await createTestContext();
    const invite = await ctx.newInvite();
    const note = { note: "Early" };
    await expect(saveNote(depsOf(), invite.token, MAX, note)).rejects.toThrow(NOTE_MESSAGES.notSubmitted);
    await expect(saveNote(depsOf(), "b".repeat(64), MAX, note)).rejects.toThrow(NOTE_MESSAGES.notFound);
    await ctx.deps.invites.save({ ...invite, version: 1, removedAt: START.toISOString() }, invite.version);
    await expect(saveNote(depsOf(), invite.token, MAX, note)).rejects.toThrow(NOTE_MESSAGES.notFound);
  });

  it("gives up with a message after losing the save three times in a row", async () => {
    ctx = await createTestContext();
    const token = await submittedInvite(ctx, 0);
    const losing: VerdictRepository = { ...depsOf().verdicts, save: async () => false };
    await expect(saveNote(depsOf({ verdicts: losing }), token, MAX, { note: "Lost" })).rejects.toThrow(NOTE_MESSAGES.changed);
  });

  it("stores a note only over the version it read, next to old verdict rows", async () => {
    ctx = await createTestContext();
    const { verdicts } = depsOf();
    const first = noteBy(MAX, "First");
    expect(await verdicts.save(first, null)).toBe(true);
    expect(await verdicts.save(first, null)).toBe(false);
    const changed = { ...first, version: 2, note: "Second" };
    expect(await verdicts.save(changed, 5)).toBe(false);
    expect(await verdicts.save(changed, 1)).toBe(true);
    expect(await verdicts.save(oldVerdict(ISAAC, "no", "Slow"), null)).toBe(true);
    expect(await verdicts.list()).toEqual([changed, oldVerdict(ISAAC, "no", "Slow")]);
  });

  it("names its author among the row's reviewers but changes no status: only a decision makes a row Reviewed", async () => {
    ctx = await createTestContext();
    const token = await submittedInvite(ctx, 0);
    await saveNote(depsOf(), token, MAX, { note: "Good" });
    const board = boardOf(await ctx.deps.invites.listByStatus(["submitted"]), [], ctx.clock.now(), ORIGIN);
    expect(board.columns.flatMap((column) => column.cards).map((card) => card.status.label)).toEqual(["Review pending"]);
    const sources = { invites: await ctx.deps.invites.listByStatus(["submitted"]), records: [], challenges: CHALLENGE_SEEDS, timeLimitOf: () => MINUTE_MS, now: ctx.clock.now() };
    const rows = submissionListRows({ ...sources, reviewers: reviewersOf(await depsOf().verdicts.list(), []) });
    expect(rows.map((row) => [row.status.label, row.reviewers.map((reviewer) => reviewer.name)])).toEqual([["Review pending", ["Max Reviewer"]]]);
  });
});
