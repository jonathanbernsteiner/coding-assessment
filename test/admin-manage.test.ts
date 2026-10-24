/** The card menu's actions: Resend email, Extend deadline, Remove candidate. */
import { SAMPLE } from "./challenge.ts";
import { afterEach, describe, expect, it } from "vitest";
import { ADMIN_MESSAGES } from "../lib/admin/errors.ts";
import { extendedDeadline } from "../lib/admin/extension.ts";
import { extendDeadline, removeCandidate, resendInvitation } from "../lib/admin/manage.ts";
import { updateInvite, withVersion } from "../lib/admin/update.ts";
import { findInvite } from "../lib/services/common.ts";
import { bootWorkspace } from "../lib/services/boot.ts";
import { InviteExpiredError } from "../lib/services/errors.ts";
import { bootAndEnter, createTestContext, type TestContext } from "./helpers.ts";
import { adminDepsOf, createMemoryMailer, ORIGIN } from "./mail-helpers.ts";
import { submittedInvite } from "./transcription-helpers.ts";

const DAY_MS = 86_400_000;
/** START is Oct 23, 2026 9:00 AM PDT, so the first deadline is Oct 30 at 11:59 PM PT. */
const FIRST_DEADLINE = "2026-10-31T06:59:59.000Z";
const NOV_2 = "2026-11-03T07:59:59.000Z";
const extend = (days: number, notify = false) => ({ days, reason: "Travelling this week", notify });

describe("Resend email", () => {
  let ctx: TestContext;
  afterEach(async () => ctx.cleanup());

  it("sends the identical invitation again, any number of times, while Invited", async () => {
    ctx = await createTestContext();
    const { mailer, sent } = createMemoryMailer();
    const invite = await ctx.newInvite();
    ctx.clock.advance(DAY_MS);
    await resendInvitation(adminDepsOf(ctx, mailer), invite.token, ORIGIN);
    const again = await resendInvitation(adminDepsOf(ctx, mailer), invite.token, ORIGIN);
    expect(sent).toHaveLength(2);
    expect(sent[1]).toEqual(sent[0]);
    expect(sent[0]?.html).toContain(`href="${ORIGIN}/c/${invite.token}"`);
    expect(sent[0]?.text).toContain("by Oct 30, 2026 at 11:59 PM PT");
    expect(again).toMatchObject({ emailedAt: ctx.clock.now().toISOString(), deadline: invite.deadline });
  });

  it("refuses without email set up, once started, and once expired", async () => {
    ctx = await createTestContext();
    const { mailer, sent } = createMemoryMailer();
    const invite = await ctx.newInvite();
    await expect(resendInvitation(adminDepsOf(ctx, null), invite.token, ORIGIN)).rejects.toThrow(ADMIN_MESSAGES.mailNotReady);
    const started = await ctx.newInvite();
    await bootAndEnter(ctx.deps, started.token);
    await expect(resendInvitation(adminDepsOf(ctx, mailer), started.token, ORIGIN)).rejects.toThrow(ADMIN_MESSAGES.resendNotInvited);
    ctx.clock.advance(8 * DAY_MS);
    await expect(resendInvitation(adminDepsOf(ctx, mailer), invite.token, ORIGIN)).rejects.toThrow(ADMIN_MESSAGES.resendNotInvited);
    expect(sent).toHaveLength(0);
  });
});

describe("Extend deadline", () => {
  let ctx: TestContext;
  afterEach(async () => ctx.cleanup());

  it("adds the days to the invite's own deadline and replaces an earlier extension", async () => {
    ctx = await createTestContext();
    const deps = adminDepsOf(ctx, null);
    const invite = await ctx.newInvite();
    expect(invite.deadline).toBe(FIRST_DEADLINE);
    const first = await extendDeadline(deps, invite.token, extend(3), ORIGIN);
    expect(first).toMatchObject({ isNotified: false, invite: { deadline: NOV_2, extension: { days: 3, reason: "Travelling this week", at: ctx.clock.now().toISOString() } } });
    expect(first.invite.state).toEqual(invite.state);
    const second = await extendDeadline(deps, invite.token, extend(1), ORIGIN);
    expect(second.invite.deadline).toBe("2026-11-01T06:59:59.000Z");
    expect(second.invite.extension?.days).toBe(1);
  });

  it("counts from today once the deadline passed, so an expired candidate can start again", async () => {
    ctx = await createTestContext();
    const invite = await ctx.newInvite();
    ctx.clock.advance(10 * DAY_MS);
    await expect(bootWorkspace(ctx.deps, invite.token)).rejects.toBeInstanceOf(InviteExpiredError);
    const { invite: extended } = await extendDeadline(adminDepsOf(ctx, null), invite.token, extend(2), ORIGIN);
    expect(extended.deadline).toBe("2026-11-05T07:59:59.000Z");
    expect((await bootWorkspace(ctx.deps, invite.token)).state.status).toBe("active");
  });

  it("emails the new date only when asked, set up, and the candidate has not started", async () => {
    ctx = await createTestContext();
    const { mailer, sent } = createMemoryMailer();
    const invite = await ctx.newInvite();
    expect((await extendDeadline(adminDepsOf(ctx, mailer), invite.token, extend(3, true), ORIGIN)).isNotified).toBe(true);
    expect(sent[0]?.text).toContain("deadline is Nov 2, 2026 at 11:59 PM PT");
    expect((await extendDeadline(adminDepsOf(ctx, mailer), invite.token, extend(3, false), ORIGIN)).isNotified).toBe(false);
    expect((await extendDeadline(adminDepsOf(ctx, null), invite.token, extend(3, true), ORIGIN)).isNotified).toBe(false);
    const started = await ctx.newInvite();
    await bootAndEnter(ctx.deps, started.token);
    const inProgress = await extendDeadline(adminDepsOf(ctx, mailer), started.token, extend(3, true), ORIGIN);
    expect(inProgress).toMatchObject({ isNotified: false, invite: { deadline: NOV_2 } });
    expect(sent).toHaveLength(1);
  });

  it("refuses after the submit, and a choice that still lands in the past", async () => {
    ctx = await createTestContext();
    const deps = adminDepsOf(ctx, null);
    const done = await submittedInvite(ctx, 0);
    await expect(extendDeadline(deps, done, extend(3), ORIGIN)).rejects.toThrow(ADMIN_MESSAGES.extendSubmitted);
    const invite = await ctx.newInvite();
    await extendDeadline(deps, invite.token, extend(20), ORIGIN);
    ctx.clock.advance(12 * DAY_MS);
    await expect(extendDeadline(deps, invite.token, extend(2), ORIGIN)).rejects.toThrow(ADMIN_MESSAGES.extendPast("Nov 1, 2026 at 11:59 PM PT"));
    expect(extendedDeadline((await ctx.deps.invites.findByToken(invite.token)) ?? invite, SAMPLE, 30, ctx.clock.now()).toISOString()).toBe("2026-11-30T07:59:59.000Z");
  });
});

describe("Remove candidate", () => {
  let ctx: TestContext;
  afterEach(async () => ctx.cleanup());

  it("revokes a not started invitation: the record stays, the link stops working", async () => {
    ctx = await createTestContext();
    const invite = await ctx.newInvite();
    const removed = await removeCandidate(adminDepsOf(ctx, null), invite.token);
    expect(removed.removedAt).toBe(ctx.clock.now().toISOString());
    expect(await ctx.deps.invites.findByToken(invite.token)).toMatchObject({ token: invite.token, removedAt: removed.removedAt });
    expect(await findInvite(ctx.deps, invite.token)).toBeNull();
    await expect(removeCandidate(adminDepsOf(ctx, null), invite.token)).rejects.toThrow(ADMIN_MESSAGES.notFound);
  });

  it("refuses anyone who started, booting included", async () => {
    ctx = await createTestContext({ createDelayMs: 50 });
    const invite = await ctx.newInvite();
    const booting = bootWorkspace(ctx.deps, invite.token);
    await new Promise((resolve) => setTimeout(resolve, 10));
    await expect(removeCandidate(adminDepsOf(ctx, null), invite.token)).rejects.toThrow(ADMIN_MESSAGES.removeStarted);
    expect((await booting).state.status).toBe("active");
    await expect(removeCandidate(adminDepsOf(ctx, null), invite.token)).rejects.toThrow(ADMIN_MESSAGES.removeStarted);
  });
});

describe("company edits next to candidate saves", () => {
  let ctx: TestContext;
  afterEach(async () => ctx.cleanup());

  it("reads again when a candidate request saved first, and gives up after three lost saves", async () => {
    ctx = await createTestContext();
    const invite = await ctx.newInvite();
    const { invites } = ctx.deps;
    let interruptions = 1;
    const racing = {
      ...invites,
      save: async (next: Parameters<typeof invites.save>[0], expected: number) => {
        if (interruptions > 0) {
          interruptions -= 1;
          const current = await invites.findByToken(next.token);
          if (current !== null) await invites.save({ ...current, version: current.version + 1 }, current.version);
        }
        return invites.save(next, expected);
      },
    };
    const stamp = ctx.clock.now().toISOString();
    const { after } = await updateInvite({ invites: racing }, invite.token, (current) => withVersion(current, { emailedAt: stamp }));
    expect(after.version).toBe(invite.version + 2);
    expect((await invites.findByToken(invite.token))?.emailedAt).toBe(stamp);

    const alwaysLosing = { ...invites, save: async () => false };
    await expect(updateInvite({ invites: alwaysLosing }, invite.token, (current) => withVersion(current, { emailedAt: stamp }))).rejects.toThrow(ADMIN_MESSAGES.changed);
  });
});
