/** The 30 minute clock starts on the candidate's first entry (browser open or desktop connect), not at boot. */
import { afterEach, describe, expect, it } from "vitest";
import { MINUTE_MS, remainingMs } from "../lib/invite/timer.ts";
import { enterWindowMsOf, UNATTENDED_MESSAGE } from "../lib/invite/transitions.ts";
import { bootWorkspace, enterWorkspace, resetWorkspace, sweepDueInvites, syncInvite, USER_MESSAGES } from "../lib/services/index.ts";
import { sandboxTimeoutMsOf } from "../workspace/config.ts";
import { SAMPLE } from "./challenge.ts";
import { createTestContext, START, type TestContext, TIME_LIMIT_MS } from "./helpers.ts";

/** Library Loans: 30 minutes plus the 5 minute buffer. */
const SANDBOX_TIMEOUT_MS = sandboxTimeoutMsOf(SAMPLE);
const ENTER_WINDOW_MS = enterWindowMsOf(SAMPLE.id);

let ctx: TestContext;
afterEach(() => ctx.cleanup());

const later = (ms: number) => new Date(START.getTime() + ms).toISOString();

async function stateOf(token: string) {
  return (await ctx.deps.invites.findByToken(token))?.state;
}

describe("the clock waits for the first entry", () => {
  it("stands still after boot, however long the candidate waits", async () => {
    ctx = await createTestContext();
    const invite = await ctx.newInvite();
    await bootWorkspace(ctx.deps, invite.token);
    ctx.clock.advance(ENTER_WINDOW_MS - 1);

    expect((await syncInvite(ctx.deps, invite.token))?.state).toMatchObject({ status: "active", startedAt: null });
    expect(ctx.fake.collected).toHaveLength(0);
  });

  it("starts on the first entry and gives the sandbox its full time from there", async () => {
    ctx = await createTestContext();
    const invite = await ctx.newInvite();
    await bootWorkspace(ctx.deps, invite.token);
    ctx.clock.advance(8 * MINUTE_MS);
    const entered = await enterWorkspace(ctx.deps, invite.token);

    expect(entered.state).toMatchObject({ status: "active", startedAt: later(8 * MINUTE_MS) });
    expect(ctx.fake.keptAlive).toEqual([{ sandboxId: "sbx-1", until: later(8 * MINUTE_MS + SANDBOX_TIMEOUT_MS) }]);
  });

  it("never restarts: later entries, reloads and a reset keep the first start", async () => {
    ctx = await createTestContext();
    const invite = await ctx.newInvite();
    await bootWorkspace(ctx.deps, invite.token);
    await enterWorkspace(ctx.deps, invite.token);
    ctx.clock.advance(10 * MINUTE_MS);
    await enterWorkspace(ctx.deps, invite.token);
    await syncInvite(ctx.deps, invite.token);
    const reset = await resetWorkspace(ctx.deps, invite.token);
    await enterWorkspace(ctx.deps, invite.token);

    expect(reset.state).toMatchObject({ status: "active", startedAt: START.toISOString(), workspace: { sandboxId: "sbx-2" } });
    const state = await stateOf(invite.token);
    if (state?.status !== "active" || state.startedAt === null) throw new Error("expected a running clock");
    expect(remainingMs(state.startedAt, ctx.clock.now(), TIME_LIMIT_MS)).toBe(20 * MINUTE_MS);
    expect(ctx.fake.keptAlive).toHaveLength(1);
  });

  it("keeps waiting through a reset before the first entry", async () => {
    ctx = await createTestContext();
    const invite = await ctx.newInvite();
    await bootWorkspace(ctx.deps, invite.token);
    ctx.clock.advance(5 * MINUTE_MS);
    const reset = await resetWorkspace(ctx.deps, invite.token);

    expect(reset.state).toMatchObject({ status: "active", startedAt: null, bootedAt: later(5 * MINUTE_MS) });
  });

  it("does not start when the sandbox cannot be kept alive, and says what to do", async () => {
    ctx = await createTestContext({ keepAliveFailures: [new Error("sandbox stopped")] });
    const invite = await ctx.newInvite();
    await bootWorkspace(ctx.deps, invite.token);
    const failed = await enterWorkspace(ctx.deps, invite.token);

    expect(failed.state).toMatchObject({ status: "active", startedAt: null, lastError: USER_MESSAGES.enterFailed });
    expect((await enterWorkspace(ctx.deps, invite.token)).state).toMatchObject({ startedAt: START.toISOString(), lastError: null });
  });
});

describe("the safety stop for a workspace nobody enters", () => {
  it("goes back to the start and stops the sandbox once the window has passed", async () => {
    ctx = await createTestContext();
    const invite = await ctx.newInvite();
    await bootWorkspace(ctx.deps, invite.token);
    ctx.clock.advance(ENTER_WINDOW_MS);

    expect((await syncInvite(ctx.deps, invite.token))?.state).toEqual({ status: "invited", lastError: UNATTENDED_MESSAGE });
    expect(ctx.fake.stopped).toEqual(["sbx-1"]);
    expect((await bootWorkspace(ctx.deps, invite.token)).state).toMatchObject({ status: "active", startedAt: null });
  });

  it("is also done by the cron sweep, and leaves entered workspaces alone", async () => {
    ctx = await createTestContext();
    const idle = await ctx.newInvite();
    const working = await ctx.newInvite();
    await bootWorkspace(ctx.deps, idle.token);
    await bootWorkspace(ctx.deps, working.token);
    await enterWorkspace(ctx.deps, working.token);
    ctx.clock.advance(ENTER_WINDOW_MS);

    expect(await sweepDueInvites(ctx.deps)).toMatchObject({ checked: 2, failed: 0 });
    expect((await stateOf(idle.token))?.status).toBe("invited");
    expect((await stateOf(working.token))?.status).toBe("submitted");
    expect(ctx.fake.stopped).toEqual(expect.arrayContaining(["sbx-1", "sbx-2"]));
  });
});
