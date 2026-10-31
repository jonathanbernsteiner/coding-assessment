/** "Test runs" test runs: flagged as test, never on the board or in Submissions, deleted with their files after 24 h. */
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { boardOf } from "../lib/admin/board.ts";
import { listedInvites } from "../lib/admin/find.ts";
import { challengeCards } from "../lib/challenges/catalog.ts";
import { CHALLENGE_SEEDS } from "../lib/challenges/registry.ts";
import { ALL_INVITE_STATUSES } from "../lib/invite/stage.ts";
import { reviewIdFor } from "../lib/review/identity.ts";
import { isExpiredTestRun, TEST_RUN_EMAIL, TEST_RUN_LIFETIME_MS, TEST_RUN_NAME } from "../lib/invite/test-run.ts";
import { createTestRun, deleteExpiredTestRuns, deleteTestRunByHand, endTestRun, listTestRuns, NO_QUESTIONS_MESSAGE, renameTestRun, TEST_RUN_ENDED_REASON, testRunnerOf } from "../lib/services/test-runs.ts";
import { testRunRows } from "../lib/challenges/test-run-rows.ts";
import { submissionListRows } from "../lib/submissions/row.ts";
import { bootAndEnter, createTestContext, type TestContext } from "./helpers.ts";
import { ORIGIN } from "./mail-helpers.ts";
import { cleanupDepsOf, EVERYTHING_STORED, finishedRun, NOTHING_STORED, storedFor } from "./test-run-helpers.ts";

const MINUTE_MS = 60_000;

describe("Test runs test runs", () => {
  let ctx: TestContext;
  afterEach(async () => ctx.cleanup());

  it("stores a test invite to the challenge, flagged as test and never emailed", async () => {
    ctx = await createTestContext();
    const run = await createTestRun(ctx.deps, "library-loans");
    expect(run).toMatchObject({ challengeId: "library-loans", name: `${TEST_RUN_NAME} #1`, email: TEST_RUN_EMAIL, isTest: true, emailedAt: null, state: { status: "invited" } });
    expect(await ctx.deps.invites.findByToken(run.token)).toEqual(run);
    await expect(createTestRun(ctx.deps, "no-such-challenge")).rejects.toThrow(/Unknown challenge/);
  });

  it("runs under the signed-in reviewer's name and email, numbered, and lists only theirs", async () => {
    ctx = await createTestContext();
    const member = { id: "00000000-0000-4000-8000-000000000001", email: "max@example.org", name: "Max Muster", role: "reviewer" as const, passwordHash: null, createdAt: ctx.clock.now().toISOString(), lastLoginAt: null };
    const runner = testRunnerOf({ kind: "member", member });
    expect(runner).toEqual({ name: "Max Muster", email: "max@example.org" });
    expect(testRunnerOf({ kind: "break-glass" })).toEqual({ name: TEST_RUN_NAME, email: TEST_RUN_EMAIL });
    const first = await createTestRun(ctx.deps, "library-loans", runner);
    ctx.clock.advance(MINUTE_MS);
    const second = await createTestRun(ctx.deps, "library-loans", runner);
    await createTestRun(ctx.deps, "library-loans");
    expect([first.name, second.name]).toEqual(["Max Muster #1", "Max Muster #2"]);
    expect((await listTestRuns(ctx.deps.invites, "library-loans", runner)).map((run) => run.name).toSorted()).toEqual(["Max Muster #1", "Max Muster #2"]);
    const rows = testRunRows(await listTestRuns(ctx.deps.invites, "library-loans", runner), [], ctx.clock.now());
    expect(rows.map((row) => [row.name, row.status, row.dateLabel, row.reportHref])).toEqual([
      ["Max Muster #2", "invited", "Created", null],
      ["Max Muster #1", "invited", "Created", null],
    ]);
    expect(rows[0]?.date).toMatch(/^Oct 23, 2026, \d{1,2}:\d{2} [AP]M PT$/);
  });

  it("refuses a run of a challenge without questions", async () => {
    ctx = await createTestContext();
    const current = await ctx.deps.challenges.get("library-loans");
    await ctx.deps.challenges.save({ ...current, questions: [], version: current.version + 1 }, current.version);
    await expect(createTestRun(ctx.deps, "library-loans")).rejects.toThrow(NO_QUESTIONS_MESSAGE);
  });

  it("renames a run at its version and deletes one by hand with its files, never a candidate", async () => {
    ctx = await createTestContext();
    const run = await createTestRun(ctx.deps, "library-loans");
    expect(await renameTestRun(ctx.deps.invites, run.token, run.version + 5, "Dry run")).toBe(false);
    expect(await renameTestRun(ctx.deps.invites, run.token, run.version, "Dry run")).toBe(true);
    expect((await ctx.deps.invites.findByToken(run.token))?.name).toBe("Dry run");
    await finishedRun(ctx, run.token);
    const submitted = await ctx.deps.invites.findByToken(run.token);
    expect(testRunRows([submitted!], [], ctx.clock.now())[0]).toMatchObject({ status: "video_missing", dateLabel: "Submitted", reportHref: `/r/${reviewIdFor(run.token)}` });
    const candidate = await ctx.newInvite();
    expect(await deleteTestRunByHand(cleanupDepsOf(ctx), candidate.token)).toBe(false);
    expect(await deleteTestRunByHand(cleanupDepsOf(ctx), run.token)).toBe(true);
    expect(await storedFor(ctx, run.token)).toEqual(NOTHING_STORED);
    expect(await ctx.deps.invites.findByToken(candidate.token)).not.toBeNull();
  });

  it("reads invites stored before test runs existed as candidate invites", async () => {
    ctx = await createTestContext();
    const invite = await ctx.newInvite();
    expect(invite.isTest).toBe(false);
    const { isTest: _dropped, ...older } = invite;
    await writeFile(join(ctx.dataDir, "invites", `${invite.token}.json`), JSON.stringify(older));
    expect((await ctx.deps.invites.findByToken(invite.token))?.isTest).toBe(false);
  });

  it("leaves test runs off the board, out of Submissions and out of the challenge's invite count", async () => {
    ctx = await createTestContext();
    const candidate = await ctx.newInvite();
    await bootAndEnter(ctx.deps, candidate.token);
    const run = await createTestRun(ctx.deps, "library-loans");
    await bootAndEnter(ctx.deps, run.token);

    const listed = await listedInvites(ctx.deps.invites);
    expect(listed.map((invite) => invite.token)).toEqual([candidate.token]);
    const all = await ctx.deps.invites.listByStatus(ALL_INVITE_STATUSES);
    const board = boardOf(all, [], ctx.clock.now(), ORIGIN);
    expect(board.columns.flatMap((column) => column.cards.map((card) => card.token))).toEqual([candidate.token]);
    const rows = submissionListRows({ invites: all, records: [], challenges: CHALLENGE_SEEDS, timeLimitOf: () => 30 * MINUTE_MS, now: ctx.clock.now() });
    expect(rows.map((row) => row.reviewId)).toEqual([reviewIdFor(candidate.token)]);
    expect(challengeCards(CHALLENGE_SEEDS, all).map((card) => [card.id, card.inviteCount, card.candidates])).toEqual([["library-loans", 1, "1 candidate"]]);
  });

  it("expires a test run 24 hours after it was made, and never a candidate invite", async () => {
    ctx = await createTestContext();
    const run = await createTestRun(ctx.deps, "library-loans");
    const candidate = await ctx.newInvite();
    expect(isExpiredTestRun(run, new Date(Date.parse(run.createdAt) + TEST_RUN_LIFETIME_MS - 1))).toBe(false);
    expect(isExpiredTestRun(run, new Date(Date.parse(run.createdAt) + TEST_RUN_LIFETIME_MS))).toBe(true);
    expect(isExpiredTestRun(candidate, new Date(Date.parse(candidate.createdAt) + 100 * TEST_RUN_LIFETIME_MS))).toBe(false);
  });

  it("deletes a test run older than 24 hours with its submission, recording, clips and transcript", async () => {
    ctx = await createTestContext();
    const run = await createTestRun(ctx.deps, "library-loans");
    await finishedRun(ctx, run.token);
    const candidate = await ctx.newInvite();
    await finishedRun(ctx, candidate.token);
    expect(await storedFor(ctx, run.token)).toEqual(EVERYTHING_STORED);

    ctx.clock.advance(TEST_RUN_LIFETIME_MS - MINUTE_MS);
    expect(await deleteExpiredTestRuns(cleanupDepsOf(ctx))).toEqual({ checked: 2, deleted: 0, failed: 0 });
    expect(await storedFor(ctx, run.token)).toEqual(EVERYTHING_STORED);

    ctx.clock.advance(MINUTE_MS);
    expect(await deleteExpiredTestRuns(cleanupDepsOf(ctx))).toEqual({ checked: 2, deleted: 1, failed: 0 });
    expect(await storedFor(ctx, run.token)).toEqual(NOTHING_STORED);
    expect(await storedFor(ctx, candidate.token)).toEqual(EVERYTHING_STORED);
    expect(await deleteExpiredTestRuns(cleanupDepsOf(ctx))).toEqual({ checked: 1, deleted: 0, failed: 0 });
  });

  it("keeps the invite when a file fails to delete, so the next run tries again", async () => {
    ctx = await createTestContext();
    const run = await createTestRun(ctx.deps, "library-loans");
    ctx.clock.advance(TEST_RUN_LIFETIME_MS);
    const deps = cleanupDepsOf(ctx);
    const failing = { ...deps, media: { ...deps.media, deleteAll: () => Promise.reject(new Error("bucket unavailable")) } };
    expect(await deleteExpiredTestRuns(failing)).toEqual({ checked: 1, deleted: 0, failed: 1 });
    expect(await ctx.deps.invites.findByToken(run.token)).not.toBeNull();
    expect(await deleteExpiredTestRuns(deps)).toEqual({ checked: 1, deleted: 1, failed: 0 });
    expect(await ctx.deps.invites.findByToken(run.token)).toBeNull();
  });
});

describe("Open run and End run", () => {
  let ctx: TestContext;
  afterEach(() => ctx.cleanup());

  it("ends a running run: its link stops, its workspace stops, the row stays as Ended with its report", async () => {
    ctx = await createTestContext();
    const run = await createTestRun(ctx.deps, "library-loans");
    const fresh = testRunRows([run], [], ctx.clock.now())[0];
    expect(fresh).toMatchObject({ openHref: `/c/${run.token}`, isEnded: false, reportHref: null });
    await bootAndEnter(ctx.deps, run.token);
    expect(await endTestRun(ctx.deps, run.token)).toBe(true);
    const ended = await ctx.deps.invites.findByToken(run.token);
    expect(ended?.withdrawn?.reason).toBe(TEST_RUN_ENDED_REASON);
    expect(ctx.fake.stopped).toContain("sbx-1");
    const row = testRunRows(ended === null ? [] : [ended], [], ctx.clock.now())[0];
    expect(row).toMatchObject({ openHref: null, isEnded: true });
    expect(row?.reportHref).not.toBeNull();
    expect(await endTestRun(ctx.deps, run.token)).toBe(true);
    const candidate = await ctx.newInvite();
    expect(await endTestRun(ctx.deps, candidate.token)).toBe(false);
  });
});
