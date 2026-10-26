/** The four statuses on top of the fine board status: Not started (with the In progress chip), Review pending, Reviewed, Expired. */
import { sessionFacts } from "../lib/review/session-facts.ts";
import { afterEach, describe, expect, it } from "vitest";
import { chipStatusOfFine, decisionOf, listStatusOf, statusViewOf, statusViewOfFine } from "../lib/admin/list-status.ts";
import { matchesStatusFilter, STATUS_FILTER_OPTIONS } from "../lib/admin/status-filter.ts";
import { BOARD_STATUS_LABELS, type BoardStatus, menuOf } from "../lib/admin/status.ts";
import { reopenWalkthrough } from "../lib/services/actions/reopen-walkthrough.ts";
import { markWithdrawn } from "../lib/services/actions/withdraw.ts";
import { boardWithEveryStatus, transcribe } from "./board-helpers.ts";
import { bootAndEnter, createTestContext, type TestContext } from "./helpers.ts";
import { adminDepsOf, ORIGIN } from "./mail-helpers.ts";
import { submittedInvite } from "./transcription-helpers.ts";


describe("the four statuses", () => {
  let ctx: TestContext;
  afterEach(async () => ctx?.cleanup());

  it("gives every fine state its chip and nothing beside it", () => {
    const chips = Object.fromEntries((Object.keys(BOARD_STATUS_LABELS) as BoardStatus[]).map((fine) => [fine, chipStatusOfFine(fine)]));
    expect(chips).toEqual({ invited: "not_started", in_progress: "in_progress", expired: "expired", uploaded: "not_started", withdrawn: "not_started", video_missing: "review_pending", submitted: "review_pending", transcribed: "review_pending" });
    expect(statusViewOfFine("in_progress", "not_started")).toEqual({ key: "in_progress", list: "not_started", chip: "in_progress", label: "In progress", tone: "neutral" });
    expect(statusViewOfFine("expired", "expired")).toMatchObject({ chip: "expired", label: "Expired", tone: "neutral" });
  });

  it("reads Reviewed off a decision alone, only once the code is in; a verdict or note changes nothing", async () => {
    ctx = await createTestContext();
    const { invites, records, tokens } = await boardWithEveryStatus(ctx);
    const byToken = new Map(invites.map((invite) => [invite.token, invite]));
    const of = (token: string) => byToken.get(token) ?? (() => { throw new Error("no invite"); })();
    const now = ctx.clock.now();
    expect([listStatusOf(of(tokens.fresh), "advance", now), listStatusOf(of(tokens.working), "reject", now), listStatusOf(of(tokens.expired), "advance", now)]).toEqual(["not_started", "not_started", "expired"]);
    expect([listStatusOf(of(tokens.submitted), "pending", now), listStatusOf(of(tokens.submitted), "reject", now), listStatusOf(of(tokens.transcribed), "advance", now)]).toEqual(["review_pending", "reviewed", "reviewed"]);
    const transcribed = records.find((each) => each.token === tokens.transcribed) ?? null;
    expect(statusViewOf(of(tokens.transcribed), transcribed, now, "advance")).toEqual({ key: "transcribed", list: "reviewed", chip: "reviewed", label: "Reviewed", tone: "good" });
    expect(statusViewOf(of(tokens.submitted), null, now)).toEqual({ key: "video_missing", list: "review_pending", chip: "review_pending", label: "Review pending", tone: "caution" });
    expect(statusViewOf(of(tokens.working), null, now)).toEqual({ key: "in_progress", list: "not_started", chip: "in_progress", label: "In progress", tone: "neutral" });
    expect(statusViewOf(of(tokens.expired), null, now)).toMatchObject({ key: "expired", list: "expired", chip: "expired", label: "Expired" });
    expect(statusViewOf(of(tokens.fresh), null, now)).toMatchObject({ key: "invited", list: "not_started", chip: "not_started", label: "Not started" });
    expect([decisionOf(tokens.submitted, new Map([[tokens.submitted, "reject"]])), decisionOf(tokens.submitted, new Map())]).toEqual(["reject", "pending"]);
  });

  it("keeps a withdrawn candidate in the status of what they had done with the word withdrawn, and says transcribing while the transcripts run", async () => {
    ctx = await createTestContext();
    const working = await ctx.newInvite();
    await bootAndEnter(ctx.deps, working.token);
    const done = await submittedInvite(ctx);
    const gone = await markWithdrawn(ctx.deps, working.token, "Took another offer");
    const now = ctx.clock.now();
    // One who had started reads "In progress · withdrawn", and their clock stopped at the withdrawal.
    expect(statusViewOf(gone, null, now)).toMatchObject({ key: "withdrawn", list: "not_started", chip: "in_progress", label: "In progress" });
    const later = new Date(now.getTime() + 10 * 60_000);
    expect(statusViewOf(gone, null, new Date(Date.parse(gone.deadline) + 1))).toMatchObject({ list: "not_started", chip: "in_progress" });
    expect(sessionFacts(gone, 30 * 60_000, later)).toMatchObject({ stoppedAt: gone.withdrawn?.at, timeUsedMs: sessionFacts(gone, 30 * 60_000, now).timeUsedMs });
    const doneInvite = await ctx.deps.invites.findByToken(done);
    if (doneInvite === null) throw new Error("no invite");
    expect(statusViewOf(doneInvite, null, now)).toMatchObject({ key: "submitted", list: "review_pending" });
    await transcribe(ctx, done);
    const [transcript] = await ctx.transcripts.list();
    expect(statusViewOf(doneInvite, transcript ?? null, now)).toMatchObject({ key: "transcribed", list: "review_pending" });
    const withdrawnLater = await markWithdrawn(ctx.deps, done, "Moved on");
    expect(statusViewOf(withdrawnLater, transcript ?? null, now, "advance")).toMatchObject({ key: "withdrawn", list: "reviewed", label: "Reviewed" });
  });

  it("filters by what the chip says: Not started leaves In progress out, the withdrawn show only while Withdrawn is ticked", () => {
    const fresh = { key: "invited" as const, chip: "not_started" as const };
    const working = { key: "in_progress" as const, chip: "in_progress" as const };
    const gone = { key: "withdrawn" as const, chip: "review_pending" as const };
    expect(STATUS_FILTER_OPTIONS.map((option) => option.label)).toEqual(["Not started", "In progress", "Review pending", "Reviewed", "Expired", "Video missing", "Awaiting invite", "Withdrawn"]);
    expect([matchesStatusFilter(fresh, []), matchesStatusFilter(working, []), matchesStatusFilter(gone, [])]).toEqual([true, true, false]);
    expect([matchesStatusFilter(fresh, ["not_started"]), matchesStatusFilter(working, ["not_started"]), matchesStatusFilter(working, ["in_progress"])]).toEqual([true, false, true]);
    expect([matchesStatusFilter(gone, ["withdrawn"]), matchesStatusFilter(fresh, ["withdrawn"]), matchesStatusFilter(gone, ["review_pending"])]).toEqual([true, false, false]);
    // The fine states no chip names any more are Status choices of their own.
    const missing = { key: "video_missing" as const, chip: "review_pending" as const };
    expect([matchesStatusFilter(missing, ["video_missing"]), matchesStatusFilter(missing, ["review_pending"]), matchesStatusFilter(fresh, ["video_missing"])]).toEqual([true, true, false]);
  });

  it("keeps a reopened video step under Review pending, and hides Reopen walkthrough while its window is open", async () => {
    ctx = await createTestContext();
    const DAY_MS = 86_400_000;
    const missing = await submittedInvite(ctx, 0);
    const done = await submittedInvite(ctx);
    const deps = adminDepsOf(ctx, null);
    const requested = (await reopenWalkthrough(deps, missing, { days: 5, reason: "Please record it", notify: false, kind: "missing_video" }, ORIGIN)).invite;
    const reRecord = (await reopenWalkthrough(deps, done, { days: 2, reason: "Audio was inaudible", notify: false, kind: "re_record" }, ORIGIN)).invite;
    const now = ctx.clock.now();
    expect(statusViewOf(requested, null, now)).toMatchObject({ key: "video_missing", list: "review_pending", label: "Review pending" });
    expect(statusViewOf(reRecord, null, now)).toMatchObject({ key: "video_missing", list: "review_pending", label: "Review pending" });
    expect(menuOf(requested, now)).toMatchObject({ reopen: false, withdraw: true });
    ctx.clock.advance(3 * DAY_MS);
    const later = ctx.clock.now();
    expect(menuOf(reRecord, later)).toMatchObject({ reopen: true });
  });
});
