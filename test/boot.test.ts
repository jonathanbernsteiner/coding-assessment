import { afterEach, describe, expect, it } from "vitest";
import { MINUTE_MS, remainingMs } from "../lib/invite/timer.ts";
import { OPERATION_STALE_MS } from "../lib/invite/transitions.ts";
import { viewOf } from "../lib/invite/view.ts";
import {
  bootWorkspace,
  InviteExpiredError,
  InviteNotFoundError,
  syncInvite,
  USER_MESSAGES,
} from "../lib/services/index.ts";
import { bootAndEnter, createTestContext, START, type TestContext, TIME_LIMIT_MS } from "./helpers.ts";

let ctx: TestContext;
afterEach(() => ctx.cleanup());

describe("boot", () => {
  it("creates one workspace; the clock waits for the candidate's first entry", async () => {
    ctx = await createTestContext();
    const invite = await ctx.newInvite();
    const booted = await bootWorkspace(ctx.deps, invite.token);

    expect(ctx.fake.created).toEqual(["sbx-1"]);
    expect(booted.state).toMatchObject({ status: "active", startedAt: null, bootedAt: START.toISOString(), workspace: { sandboxId: "sbx-1" } });
    expect(await ctx.deps.invites.findByToken(invite.token)).toEqual(booted);
  });

  it("never creates a second workspace on a double click", async () => {
    ctx = await createTestContext({ createDelayMs: 20 });
    const invite = await ctx.newInvite();
    await Promise.all([bootWorkspace(ctx.deps, invite.token), bootWorkspace(ctx.deps, invite.token)]);

    expect(ctx.fake.created).toEqual(["sbx-1"]);
    const stored = await ctx.deps.invites.findByToken(invite.token);
    expect(stored?.state).toMatchObject({ status: "active", workspace: { sandboxId: "sbx-1" } });
  });

  it("ignores a second boot later and keeps the clock", async () => {
    ctx = await createTestContext();
    const invite = await ctx.newInvite();
    const first = await bootWorkspace(ctx.deps, invite.token);
    ctx.clock.advance(5 * MINUTE_MS);
    const second = await bootWorkspace(ctx.deps, invite.token);

    expect(ctx.fake.created).toHaveLength(1);
    expect(second).toEqual(first);
  });

  it("does not reset the clock on reload", async () => {
    ctx = await createTestContext();
    const invite = await ctx.newInvite();
    await bootAndEnter(ctx.deps, invite.token);
    ctx.clock.advance(10 * MINUTE_MS);
    const reloaded = await syncInvite(ctx.deps, invite.token);

    if (reloaded?.state.status !== "active" || reloaded.state.startedAt === null) throw new Error("expected a running clock");
    expect(reloaded.state.startedAt).toBe(START.toISOString());
    expect(remainingMs(reloaded.state.startedAt, ctx.clock.now(), TIME_LIMIT_MS)).toBe(20 * MINUTE_MS);
    expect(ctx.fake.created).toHaveLength(1);
  });

  it("refuses to boot an expired invite", async () => {
    ctx = await createTestContext();
    const invite = await ctx.newInvite();
    ctx.clock.advance(Date.parse(invite.deadline) - START.getTime() + 1);

    await expect(bootWorkspace(ctx.deps, invite.token)).rejects.toBeInstanceOf(InviteExpiredError);
    expect(viewOf(invite, ctx.clock.now())).toBe("expired");
    expect(ctx.fake.created).toHaveLength(0);
  });

  it("knows no unknown token", async () => {
    ctx = await createTestContext();
    expect(await syncInvite(ctx.deps, "f".repeat(64))).toBeNull();
    await expect(bootWorkspace(ctx.deps, "f".repeat(64))).rejects.toBeInstanceOf(InviteNotFoundError);
  });

  it("goes back to start with a message when the sandbox fails, and can retry", async () => {
    ctx = await createTestContext({ createFailures: [new Error("quota")] });
    const invite = await ctx.newInvite();
    const failed = await bootWorkspace(ctx.deps, invite.token);
    expect(failed.state).toEqual({ status: "invited", lastError: USER_MESSAGES.bootFailed });

    const retried = await bootWorkspace(ctx.deps, invite.token);
    expect(retried.state.status).toBe("active");
    expect(ctx.fake.created).toEqual(["sbx-1"]);
  });

  it("lets the candidate boot again after a boot crashed mid way", async () => {
    ctx = await createTestContext();
    const invite = await ctx.newInvite();
    const stuck = { ...invite, version: 1, state: { status: "booting" as const, since: START.toISOString() } };
    await ctx.deps.invites.save(stuck, invite.version);

    expect((await bootWorkspace(ctx.deps, invite.token)).state.status).toBe("booting");
    ctx.clock.advance(OPERATION_STALE_MS);
    expect((await bootWorkspace(ctx.deps, invite.token)).state.status).toBe("active");
    expect(ctx.fake.created).toEqual(["sbx-1"]);
  });
});
