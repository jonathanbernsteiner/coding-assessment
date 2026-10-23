import { afterEach, describe, expect, it } from "vitest";
import { MINUTE_MS } from "../lib/invite/timer.ts";
import { bootWorkspace, submitAssessment, sweepDueInvites, syncInvite } from "../lib/services/index.ts";
import { createTestContext, type TestContext, TIME_LIMIT_MS } from "./helpers.ts";

let ctx: TestContext;
afterEach(() => ctx.cleanup());

describe("auto submit when time is up", () => {
  it("waits until the limit, then submits on the next request", async () => {
    ctx = await createTestContext();
    const invite = await ctx.newInvite();
    await bootWorkspace(ctx.deps, invite.token);

    ctx.clock.advance(TIME_LIMIT_MS - 1);
    expect((await syncInvite(ctx.deps, invite.token))?.state.status).toBe("active");
    expect(ctx.fake.collected).toHaveLength(0);

    ctx.clock.advance(1);
    const synced = await syncInvite(ctx.deps, invite.token);
    expect(synced?.state).toMatchObject({ status: "submitted", reason: "time_up" });
    expect(ctx.fake.stopped).toEqual(["sbx-1"]);
  });

  it("submits due invites from the cron sweep and leaves the rest", async () => {
    ctx = await createTestContext();
    const early = await ctx.newInvite();
    await bootWorkspace(ctx.deps, early.token);
    ctx.clock.advance(20 * MINUTE_MS);
    const late = await ctx.newInvite();
    await bootWorkspace(ctx.deps, late.token);
    const finished = await ctx.newInvite();
    await bootWorkspace(ctx.deps, finished.token);
    await submitAssessment(ctx.deps, finished.token, "candidate");

    ctx.clock.advance(10 * MINUTE_MS);
    expect(await sweepDueInvites(ctx.deps)).toEqual({ checked: 2, submitted: 1, failed: 0 });
    expect((await ctx.deps.invites.findByToken(early.token))?.state).toMatchObject({ status: "submitted", reason: "time_up" });
    expect((await ctx.deps.invites.findByToken(late.token))?.state.status).toBe("active");
  });

  it("does not collect twice when a request and the cron race", async () => {
    ctx = await createTestContext();
    const invite = await ctx.newInvite();
    await bootWorkspace(ctx.deps, invite.token);
    ctx.clock.advance(TIME_LIMIT_MS);
    await Promise.all([syncInvite(ctx.deps, invite.token), sweepDueInvites(ctx.deps)]);
    expect(ctx.fake.collected).toEqual(["sbx-1"]);
  });
});
