/**
 * A sandbox that cannot be reached at submit: while it may still be running the
 * submit is retried on the next request; once its lifetime is over the submit ends without files,
 * once, and the candidate reads why on the walkthrough page. A sandbox the API no longer knows is gone at once.
 */
import { afterEach, describe, expect, it } from "vitest";
import { MINUTE_MS } from "../lib/invite/timer.ts";
import { syncInvite } from "../lib/services/sync.ts";
import { WorkspaceGoneError } from "../lib/workspace-gateway.ts";
import { isSandboxNotFound } from "../workspace/collect.ts";
import { bootAndEnter, createTestContext, type TestContext, TIME_LIMIT_MS } from "./helpers.ts";

const GRACE_MS = 5 * MINUTE_MS;

let ctx: TestContext | undefined;
afterEach(async () => {
  await ctx?.cleanup();
  ctx = undefined;
});

describe("submit with an unreachable sandbox", () => {
  it("retries while the sandbox may still run, then ends the submit without files once its lifetime is over", async () => {
    ctx = await createTestContext({ collectFailures: [new Error("Could not get credentials"), new Error("Could not get credentials")] });
    const { token } = await ctx.newInvite();
    await bootAndEnter(ctx.deps, token);
    ctx.clock.advance(TIME_LIMIT_MS + 1_000);
    const retried = await syncInvite(ctx.deps, token);
    expect(retried?.state.status).toBe("active");
    expect(retried?.state.status === "active" ? retried.state.lastError : null).toMatch(/couldn't save/);
    ctx.clock.advance(GRACE_MS);
    const ended = await syncInvite(ctx.deps, token);
    expect(ended?.state.status).toBe("submitted");
    if (ended?.state.status !== "submitted") throw new Error("not submitted");
    expect(ended.state.submission).toBeNull();
    expect(ended.state.reason).toBe("time_up");
    expect(ended.state.collectionError).toMatch(/credentials/);
    expect(ctx.fake.collected).toHaveLength(2);
    // Nothing runs again on the next request.
    expect((await syncInvite(ctx.deps, token))?.version).toBe(ended.version);
    expect(ctx.fake.collected).toHaveLength(2);
  });

  it("treats a sandbox the API does not know as gone", () => {
    expect(isSandboxNotFound(new Error("Could not find sandbox sbx-1: Sandbox not found"))).toBe(true);
    expect(isSandboxNotFound(new Error("Could not find sandbox sbx-1: HTTP 404"))).toBe(true);
    expect(isSandboxNotFound(new Error("Could not get credentials from OIDC context"))).toBe(false);
    expect(new WorkspaceGoneError("gone")).toBeInstanceOf(Error);
  });
});
