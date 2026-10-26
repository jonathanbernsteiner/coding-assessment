/** The card menu's actions: reopen the walkthrough, request the missing video, withdraw, force delete, remind, correct details. */
import { afterEach, describe, expect, it } from "vitest";
import { ADMIN_MESSAGES } from "../lib/admin/errors.ts";
import { eventsBetween } from "../lib/history/derive.ts";
import { historyEntries } from "../lib/history/timeline.ts";
import { hasStatus, type Invite } from "../lib/invite/schema.ts";
import { forceDelete } from "../lib/services/actions/force-delete.ts";
import { remindAll } from "../lib/services/actions/remind-all.ts";
import { reopenWalkthrough } from "../lib/services/actions/reopen-walkthrough.ts";
import { updateCandidateDetails } from "../lib/services/actions/candidate-details.ts";
import { markWithdrawn } from "../lib/services/actions/withdraw.ts";
import { findInvite } from "../lib/services/common.ts";
import { recordWalkthroughEvent, startExploreClock } from "../lib/services/walkthrough.ts";
import { USER_MESSAGES } from "../lib/services/errors.ts";
import { createLocalStores } from "../lib/storage/stores.ts";
import { QUESTION_COUNT } from "./challenge.ts";
import { bootAndEnter, createTestContext, type TestContext } from "./helpers.ts";
import { adminDepsOf, createMemoryMailer, ORIGIN } from "./mail-helpers.ts";
import { submittedInvite } from "./transcription-helpers.ts";
import { startTakeEvent, storedProgress } from "./walkthrough-helpers.ts";

const DAY_MS = 86_400_000;
const REVIEWER = { id: "max", name: "Max" };
const reopen = (days: number, notify = false) => ({ days, reason: "Audio was inaudible", notify });

const stored = async (ctx: TestContext, token: string): Promise<Invite> => {
  const invite = await ctx.deps.invites.findByToken(token);
  if (invite === null) throw new Error("gone");
  return invite;
};

describe("Record the walkthrough again", () => {
  let ctx: TestContext;
  afterEach(async () => ctx.cleanup());

  it("sets the recorded answers aside under a version, reopens the record page until 11:59 PM PT, and numbers new takes on", async () => {
    ctx = await createTestContext();
    const token = await submittedInvite(ctx);
    const before = await stored(ctx, token);
    const { invite, until, isNotified } = await reopenWalkthrough(adminDepsOf(ctx, null), token, { ...reopen(5), kind: "re_record" }, ORIGIN);
    // START is Oct 23, 2026 9:00 AM PDT: five days on is Oct 28 at 11:59 PM PT.
    expect(until.toISOString()).toBe("2026-10-29T06:59:59.000Z");
    expect(isNotified).toBe(false);
    expect(invite.state.walkthrough).toBeNull();
    expect(invite.state.exploreStartedAt).toBeNull();
    expect(invite.state.reopen).toEqual({ kind: "re_record", until: "2026-10-29T06:59:59.000Z", reason: "Audio was inaudible", at: ctx.clock.now().toISOString() });
    if (!hasStatus(before, "submitted")) throw new Error("not submitted");
    // The set aside recording keeps the questions it asked; the next walkthrough copies them afresh.
    expect(invite.state.walkthroughArchive).toEqual([{ version: 1, walkthrough: before.state.walkthrough, questionSnapshot: before.state.questionSnapshot, archivedAt: ctx.clock.now().toISOString(), reason: "Audio was inaudible" }]);
    expect(before.state.questionSnapshot).toHaveLength(QUESTION_COUNT);
    expect(invite.state.questionSnapshot).toBeNull();
    expect(await storedProgress(ctx.deps, token)).toEqual({ status: "not_started", take: null, nextIndex: 0 });
    const progress = await recordWalkthroughEvent(ctx.deps, token, startTakeEvent(1));
    expect(progress).toEqual({ status: "recording", take: 2, nextIndex: 0 });
  });

  it("refuses the record page once the window closed, and the candidate side reads it as expired", async () => {
    ctx = await createTestContext();
    const token = await submittedInvite(ctx);
    await reopenWalkthrough(adminDepsOf(ctx, null), token, { ...reopen(1), kind: "re_record" }, ORIGIN);
    ctx.clock.advance(3 * DAY_MS);
    await expect(startExploreClock(ctx.deps, token)).rejects.toThrow(USER_MESSAGES.walkthroughWindowClosed);
    await expect(recordWalkthroughEvent(ctx.deps, token, startTakeEvent(1))).rejects.toThrow(USER_MESSAGES.walkthroughWindowClosed);
    const { dashboardOf } = await import("../lib/dashboard/cards.ts");
    const dashboard = dashboardOf([await stored(ctx, token)], ctx.deps.challenges === undefined ? [] : await ctx.deps.challenges.list(), {}, ctx.clock.now());
    expect(dashboard.previous[0]).toMatchObject({ chip: "Expired", action: { label: "View", isPrimary: false } });
    expect(dashboard.previous[0]?.note?.text).toContain("closed Oct 24, 2026 at 11:59 PM PT");
  });

  it("emails the re-record invitation with the new deadline when asked and set up", async () => {
    ctx = await createTestContext();
    const { mailer, sent } = createMemoryMailer();
    const token = await submittedInvite(ctx);
    const { isNotified } = await reopenWalkthrough(adminDepsOf(ctx, mailer), token, { ...reopen(5, true), kind: "re_record" }, ORIGIN);
    expect(isNotified).toBe(true);
    expect(sent[0]?.subject).toBe("[Coding Assessment] Record your walkthrough once more");
    expect(sent[0]?.text).toContain("You can record until Oct 28, 2026 at 11:59 PM PT.");
    expect(sent[0]?.html).toContain(`href="${ORIGIN}/c/${token}"`);
    expect(sent[0]?.html).toContain("Record walkthrough");
  });

  it("is only for submitted candidates; Ask for the missing video only while the video is missing", async () => {
    ctx = await createTestContext();
    const { mailer, sent } = createMemoryMailer();
    const invite = await ctx.newInvite();
    await expect(reopenWalkthrough(adminDepsOf(ctx, null), invite.token, { ...reopen(5), kind: "re_record" }, ORIGIN)).rejects.toThrow(ADMIN_MESSAGES.reopenNotSubmitted);
    const done = await submittedInvite(ctx);
    await expect(reopenWalkthrough(adminDepsOf(ctx, null), done, { ...reopen(5), kind: "missing_video" }, ORIGIN)).rejects.toThrow(ADMIN_MESSAGES.reopenVideoPresent);
    const missing = await submittedInvite(ctx, 0);
    const outcome = await reopenWalkthrough(adminDepsOf(ctx, mailer), missing, { ...reopen(5, true), kind: "missing_video" }, ORIGIN);
    expect(outcome.invite.state.reopen?.kind).toBe("missing_video");
    expect(outcome.invite.state.walkthroughArchive).toEqual([]);
    expect(sent[0]?.subject).toBe("[Coding Assessment] Your walkthrough video is missing");
    expect(sent[0]?.text).toContain("not the video that goes with it. Please record it by Oct 28, 2026 at 11:59 PM PT.");
  });
});

describe("Mark as withdrawn and Force delete", () => {
  let ctx: TestContext;
  afterEach(async () => ctx.cleanup());

  it("keeps a withdrawn record, hides it from the candidate link, and refuses before the start", async () => {
    ctx = await createTestContext();
    const working = await ctx.newInvite();
    await bootAndEnter(ctx.deps, working.token);
    const withdrawn = await markWithdrawn(adminDepsOf(ctx, null), working.token, "Accepted another offer");
    expect(withdrawn.withdrawn).toEqual({ at: ctx.clock.now().toISOString(), reason: "Accepted another offer" });
    expect(await findInvite(ctx.deps, working.token)).toBeNull();
    await expect(markWithdrawn(adminDepsOf(ctx, null), working.token, "Again")).rejects.toThrow(ADMIN_MESSAGES.withdrawn);
    const fresh = await ctx.newInvite();
    await expect(markWithdrawn(adminDepsOf(ctx, null), fresh.token, "Never started")).rejects.toThrow(ADMIN_MESSAGES.withdrawNotStarted);
  });

  it("force delete removes the invite with its files, transcript, verdicts, decision and history", async () => {
    ctx = await createTestContext();
    const stores = createLocalStores(ctx.dataDir);
    const token = await submittedInvite(ctx);
    const at = ctx.clock.now().toISOString();
    await stores.verdicts.save({ token, reviewer: REVIEWER, decision: "yes", note: "", createdAt: at, updatedAt: at, version: 1 }, null);
    await stores.decisions.save({ token, decision: "advance", decidedBy: REVIEWER, decidedAt: at, version: 1 }, null);
    expect((await stores.events.listByToken(token)).length).toBeGreaterThan(0);
    const deleted = await forceDelete(stores, token);
    expect(deleted.token).toBe(token);
    expect(await stores.invites.findByToken(token)).toBeNull();
    expect(await stores.verdicts.listByToken(token)).toEqual([]);
    expect(await stores.decisions.get(token)).toBeNull();
    expect(await stores.events.listByToken(token)).toEqual([]);
    expect(await stores.transcripts.get(token)).toBeNull();
    expect(await stores.artifacts.get(`${token}/NOTES.md`)).toBeNull();
    await expect(forceDelete(stores, token)).rejects.toThrow(ADMIN_MESSAGES.notFound);
  });
});

describe("Remind all and Candidate details", () => {
  let ctx: TestContext;
  afterEach(async () => ctx.cleanup());

  it("resends the invitation to each ticked candidate and counts the ones that were refused", async () => {
    ctx = await createTestContext();
    const { mailer, sent } = createMemoryMailer();
    const first = await ctx.newInvite();
    const second = await ctx.newInvite();
    const started = await ctx.newInvite();
    await bootAndEnter(ctx.deps, started.token);
    const outcome = await remindAll(adminDepsOf(ctx, mailer), [first.token, second.token, started.token], ORIGIN);
    expect(outcome).toEqual({ sent: 2, failed: 1, failedTokens: [started.token] });
    expect(sent.map((message) => message.subject)).toEqual(["[Coding Assessment] Assessment invitation", "[Coding Assessment] Assessment invitation"]);
  });

  it("corrects the name or email, refuses an email already on the challenge, and logs the change", async () => {
    ctx = await createTestContext();
    const invite = await ctx.newInvite();
    const other = await createOther(ctx);
    await expect(updateCandidateDetails(adminDepsOf(ctx, null), invite.token, { name: "Ada", email: other.email })).rejects.toThrow(ADMIN_MESSAGES.duplicate(other.email));
    const unchanged = await updateCandidateDetails(adminDepsOf(ctx, null), invite.token, { name: invite.name, email: invite.email });
    expect(unchanged).toEqual({ invite, isEmailChanged: false });
    const changed = await updateCandidateDetails(adminDepsOf(ctx, null), invite.token, { name: "Ada King", email: "ada.king@example.com" });
    expect(changed.isEmailChanged).toBe(true);
    expect(changed.invite).toMatchObject({ name: "Ada King", email: "ada.king@example.com", version: invite.version + 1 });
    const events = eventsBetween(invite, changed.invite, REVIEWER, "2026-10-23T17:00:00.000Z");
    expect(events).toEqual([{ token: invite.token, type: "details_changed", key: "details:2026-10-23T17:00:00.000Z", at: "2026-10-23T17:00:00.000Z", actor: REVIEWER, from: { name: "Ada Lovelace", email: "ada@example.com" }, to: { name: "Ada King", email: "ada.king@example.com" } }]);
    expect(historyEntries(events.map((event) => ({ ...event, backfilled: false }))).map((entry) => [entry.title, entry.detail])).toEqual([["Candidate details changed", "Name: Ada Lovelace → Ada King. Email: ada@example.com → ada.king@example.com"]]);
  });
});

async function createOther(ctx: TestContext): Promise<Invite> {
  const { createInvite } = await import("../lib/services/create-invite.ts");
  return createInvite(ctx.deps, { name: "Grace Hopper", email: "grace@example.com" });
}
