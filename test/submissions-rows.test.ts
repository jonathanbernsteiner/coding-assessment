/** Which candidates the Submissions table lists, with their challenge, status, dates, time used and review link. */
import { CHALLENGE_SEEDS } from "../lib/challenges/registry.ts";
import { afterEach, describe, expect, it } from "vitest";
import { removeCandidate } from "../lib/admin/manage.ts";
import { hasStatus } from "../lib/invite/schema.ts";
import { ALL_INVITE_STATUSES } from "../lib/invite/stage.ts";
import { reviewIdFor, walkthroughVersionOf } from "../lib/review/identity.ts";
import { ROLE_SEEDS } from "../lib/challenges/roles.ts";
import { type DecisionMark, everyReviewer, initialsOf, type NoteMark, reviewersOf } from "../lib/submissions/reviewers.ts";
import { csvCell, CSV_COLUMNS, submissionsCsv } from "../lib/submissions/csv.ts";
import { markWithdrawn } from "../lib/services/actions/withdraw.ts";
import { submissionListRows } from "../lib/submissions/row.ts";
import { bootAndEnter, createTestContext, START, type TestContext, TIME_LIMIT_MS } from "./helpers.ts";
import { adminDepsOf } from "./mail-helpers.ts";
import { submittedInvite } from "./transcription-helpers.ts";

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const MINUTE_MS = 60_000;

let ctx: TestContext;
afterEach(() => ctx?.cleanup());

async function markTranscribed(token: string): Promise<void> {
  const invite = await ctx.deps.invites.findByToken(token);
  if (invite === null || !hasStatus(invite, "submitted")) throw new Error("not submitted");
  const record = { token, walkthroughVersion: walkthroughVersionOf(invite), runId: "00000000-0000-4000-8000-000000000001", status: "ready" as const, startedAt: ctx.clock.now().toISOString(), finishedAt: null, error: null, model: "whisper-1", questions: [] };
  await ctx.transcripts.claim(record, () => true);
}

async function rowsNow() {
  const [invites, records] = await Promise.all([ctx.deps.invites.listByStatus(ALL_INVITE_STATUSES), ctx.transcripts.list()]);
  return submissionListRows({ invites, records, challenges: CHALLENGE_SEEDS, timeLimitOf: () => TIME_LIMIT_MS, now: ctx.clock.now() });
}

describe("submission rows", () => {
  it("lists every invited candidate with the fine state as the key, never the removed", async () => {
    ctx = await createTestContext();
    const expired = await ctx.newInvite();
    ctx.clock.advance(8 * DAY_MS);
    const transcribed = await submittedInvite(ctx);
    await markTranscribed(transcribed);
    const submitted = await submittedInvite(ctx, 0);
    const working = await ctx.newInvite();
    await bootAndEnter(ctx.deps, working.token);
    const fresh = await ctx.newInvite();
    const removed = await ctx.newInvite();
    await removeCandidate(adminDepsOf(ctx, null), removed.token);

    const rows = await rowsNow();
    const byId = Object.fromEntries(rows.map((each) => [each.reviewId, [each.status.key, each.status.list, each.status.label]]));
    // Only the chip shows; the fine state stays on the row for the Filter.
    expect(byId).toEqual({
      [reviewIdFor(expired.token)]: ["expired", "expired", "Expired"],
      [reviewIdFor(transcribed)]: ["transcribed", "review_pending", "Review pending"],
      [reviewIdFor(submitted)]: ["video_missing", "review_pending", "Review pending"],
      [reviewIdFor(working.token)]: ["in_progress", "not_started", "In progress"],
      [reviewIdFor(fresh.token)]: ["invited", "not_started", "Not started"],
    });
    expect(rows.find((each) => each.reviewId === reviewIdFor(fresh.token))).toMatchObject({ reviewHref: null, hasSubmission: false, activityAt: fresh.createdAt });
  });

  it("reads Reviewed off a decision alone (a note changes nothing), and keeps a withdrawn candidate as they were", async () => {
    ctx = await createTestContext();
    const decided = await submittedInvite(ctx, 0);
    const judged = await submittedInvite(ctx, 0);
    const open = await submittedInvite(ctx, 0);
    const gone = await submittedInvite(ctx, 0);
    await markWithdrawn(ctx.deps, gone, "Took another offer");
    const [invites, records] = await Promise.all([ctx.deps.invites.listByStatus(ALL_INVITE_STATUSES), ctx.transcripts.list()]);
    const reviewers = reviewersOf([note(judged, "Max Weber", 1)], []);
    const rows = submissionListRows({ invites, records, challenges: CHALLENGE_SEEDS, timeLimitOf: () => TIME_LIMIT_MS, now: ctx.clock.now(), reviewers, decisions: new Map([[decided, "advance"]]) });
    const byId = Object.fromEntries(rows.map((each) => [each.reviewId, [each.status.list, each.status.key]]));
    expect(byId).toEqual({
      [reviewIdFor(decided)]: ["reviewed", "video_missing"],
      [reviewIdFor(judged)]: ["review_pending", "video_missing"],
      [reviewIdFor(open)]: ["review_pending", "video_missing"],
      [reviewIdFor(gone)]: ["review_pending", "withdrawn"],
    });
  });

  it("gives the challenge, dates, time used and a review link to started candidates only", async () => {
    ctx = await createTestContext();
    const expired = await ctx.newInvite();
    ctx.clock.advance(8 * DAY_MS);
    const working = await ctx.newInvite();
    await bootAndEnter(ctx.deps, working.token);
    ctx.clock.advance(5 * MINUTE_MS);

    const rows = await rowsNow();
    const running = rows.find((each) => each.reviewId === reviewIdFor(working.token));
    expect(running).toMatchObject({
      name: "Ada Lovelace",
      email: "ada@example.com",
      challengeId: "library-loans",
      challengeTitle: "Library Loans",
      submittedAt: null,
      timeUsedMs: 5 * MINUTE_MS,
      timeLimitMs: TIME_LIMIT_MS,
      reviewHref: `/r/${reviewIdFor(working.token)}`,
    });
    expect(running?.activityAt).toBe(running?.startedAt);
    const lapsed = rows.find((each) => each.reviewId === reviewIdFor(expired.token));
    expect(lapsed).toMatchObject({ startedAt: null, submittedAt: null, timeUsedMs: null, reviewHref: null, activityAt: expired.deadline });
    expect(Date.parse(lapsed?.activityAt ?? "")).toBeGreaterThan(START.getTime());
  });

  it("dates a submitted row by its submit", async () => {
    ctx = await createTestContext();
    const token = await submittedInvite(ctx);
    const [submitted] = await rowsNow();
    const invite = await ctx.deps.invites.findByToken(token);
    if (invite === null || !hasStatus(invite, "submitted")) throw new Error("not submitted");
    expect(submitted).toMatchObject({ submittedAt: invite.state.submittedAt, activityAt: invite.state.submittedAt });
  });
});

/** A note as the verdict store keeps it: only the token, the author and the time are read. */
function note(token: string, reviewer: string, minute: number): NoteMark {
  const at = new Date(START.getTime() + minute * MINUTE_MS).toISOString();
  return { token, reviewer: { id: reviewer.toLowerCase().replace(/\s+/g, "-"), name: reviewer }, createdAt: at };
}

function decision(token: string, reviewer: string, key: DecisionMark["decision"], minute: number): DecisionMark {
  const at = new Date(START.getTime() + minute * MINUTE_MS).toISOString();
  return { token, decision: key, decidedBy: { id: reviewer.toLowerCase().replace(/\s+/g, "-"), name: reviewer }, decidedAt: at };
}

describe("reviewers on the rows", () => {
  it("names whoever decided and whoever wrote a note, in the order they did, each once; a decision back on Pending names nobody", async () => {
    ctx = await createTestContext();
    const judged = await submittedInvite(ctx, 0);
    const open = await submittedInvite(ctx, 0);
    const undone = await submittedInvite(ctx, 0);
    const notes = [note(judged, "Max Weber", 9), note(judged, "Ada Lovelace", 3), note(judged, "Ada Lovelace", 12)];
    const decisions = [decision(judged, "Jordan B", "advance", 5), decision(undone, "Max Weber", "pending", 7)];
    const reviewers = reviewersOf(notes, decisions);
    const [invites, records] = await Promise.all([ctx.deps.invites.listByStatus(ALL_INVITE_STATUSES), ctx.transcripts.list()]);
    const rows = submissionListRows({ invites, records, challenges: CHALLENGE_SEEDS, roles: ROLE_SEEDS, timeLimitOf: () => TIME_LIMIT_MS, now: ctx.clock.now(), reviewers });
    const byId = Object.fromEntries(rows.map((each) => [each.reviewId, each.reviewers.map((reviewer) => reviewer.name)]));
    expect(byId).toEqual({ [reviewIdFor(judged)]: ["Ada Lovelace", "Jordan B", "Max Weber"], [reviewIdFor(open)]: [], [reviewIdFor(undone)]: [] });
    expect(everyReviewer(rows.map((each) => each.reviewers)).map((reviewer) => reviewer.id)).toEqual(["ada-lovelace", "jordan-b", "max-weber"]);
    expect(rows[0]).toMatchObject({ roleTitle: "Software Engineer", roleId: "software-engineer" });
  });

  it("makes initials from the first and last name", () => {
    expect([initialsOf("Ada Lovelace"), initialsOf("max"), initialsOf("  Jean Paul  Sartre "), initialsOf("")]).toEqual(["AL", "M", "JS", ""]);
  });
});

describe("Export CSV", () => {
  it("writes a header and one line per row, quotes what needs it and defuses formulas", async () => {
    ctx = await createTestContext();
    const token = await submittedInvite(ctx, 0);
    const [invites, records] = await Promise.all([ctx.deps.invites.listByStatus(ALL_INVITE_STATUSES), ctx.transcripts.list()]);
    const reviewers = reviewersOf([note(token, "Max Weber", 1)], [decision(token, "Jordan B", "reject", 2)]);
    const rows = submissionListRows({ invites, records, challenges: CHALLENGE_SEEDS, roles: ROLE_SEEDS, timeLimitOf: () => TIME_LIMIT_MS, now: ctx.clock.now(), reviewers, decisions: new Map([[token, "reject"]]) });
    const [header, line, end] = submissionsCsv(rows, "https://coding-assessment.example").replace(/^\uFEFF/, "").split("\r\n");
    expect(header).toBe(CSV_COLUMNS.join(","));
    expect(header).toBe("Name,Email,Role,Assessment,Source,Status,Invited (UTC),Deadline (UTC),Submitted (UTC),Session minutes,Decision,Reviewers,Review link");
    const [row] = rows;
    expect(line).toBe(
      `Ada Lovelace,ada@example.com,Software Engineer,Library Loans,Email invite,Reviewed,${row?.invitedAt},${row?.deadline},${row?.submittedAt},${row?.timeUsedMs === null || row?.timeUsedMs === undefined ? "" : Math.round(row.timeUsedMs / MINUTE_MS)},Reject,"Max Weber, Jordan B",https://coding-assessment.example/r/${reviewIdFor(token)}`,
    );
    expect(end).toBe("");
    expect([csvCell("=HYPERLINK(1)"), csvCell("say \"hi\""), csvCell("a,b"), csvCell("-1"), csvCell("plain")]).toEqual(["'=HYPERLINK(1)", '"say ""hi"""', '"a,b"', "'-1", "plain"]);
  });
});
