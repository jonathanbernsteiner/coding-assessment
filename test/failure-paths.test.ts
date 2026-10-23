import { afterEach, describe, expect, it } from "vitest";
import { OPERATION_STALE_MS } from "../lib/invite/transitions.ts";
import { bootWorkspace, resetWorkspace, submitAssessment, syncInvite } from "../lib/services/index.ts";
import { createTestContext, failingSaves, type TestContext } from "./helpers.ts";

let ctx: TestContext;
afterEach(() => ctx.cleanup());

const POLL_MS = 2;

/** Waits until the claim is really saved; a fixed delay loses that race on a busy machine. */
async function untilStored(token: string, status: string): Promise<void> {
  const stored = await ctx.deps.invites.findByToken(token);
  if (stored?.state.status === status) return;
  await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  return untilStored(token, status);
}

describe("no sandbox leaks", () => {
  it("stops the new sandbox when the boot was overtaken while it booted", async () => {
    ctx = await createTestContext({ createDelayMs: 300 });
    const invite = await ctx.newInvite();
    const booting = bootWorkspace(ctx.deps, invite.token);
    await untilStored(invite.token, "booting");
    ctx.clock.advance(OPERATION_STALE_MS);
    await syncInvite(ctx.deps, invite.token); // settles the "crashed" boot back to invited

    const result = await booting;
    expect(result.state.status).toBe("invited");
    expect(ctx.fake.stopped).toEqual(["sbx-1"]);
  });

  it("stops the new sandbox when saving the booted invite fails", async () => {
    ctx = await createTestContext();
    const invite = await ctx.newInvite();
    const deps = failingSaves(ctx.deps, (next) => next.state.status === "active");

    await expect(bootWorkspace(deps, invite.token)).rejects.toThrow("storage unavailable");
    expect(ctx.fake.stopped).toEqual(["sbx-1"]);
  });

  it("stops the replacement sandbox when saving the reset fails", async () => {
    ctx = await createTestContext();
    const invite = await ctx.newInvite();
    await bootWorkspace(ctx.deps, invite.token);
    const deps = failingSaves(ctx.deps, (next) => next.state.status === "active");

    await expect(resetWorkspace(deps, invite.token)).rejects.toThrow("storage unavailable");
    expect(ctx.fake.stopped).toEqual(["sbx-1", "sbx-2"]);
  });
});

describe("no lost submissions", () => {
  it("keeps the sandbox running until the submit is saved, so a retry still finds the files", async () => {
    ctx = await createTestContext();
    const invite = await ctx.newInvite();
    await bootWorkspace(ctx.deps, invite.token);
    const deps = failingSaves(ctx.deps, (next) => next.state.status === "submitted");

    await expect(submitAssessment(deps, invite.token, "candidate")).rejects.toThrow("storage unavailable");
    expect(ctx.fake.stopped).toEqual([]);

    ctx.clock.advance(OPERATION_STALE_MS);
    const retried = await submitAssessment(ctx.deps, invite.token, "candidate");
    expect(retried.state).toMatchObject({ status: "submitted", collectionError: null, submission: { notes: { bytes: expect.any(Number) } } });
    expect(ctx.fake.collected).toEqual(["sbx-1", "sbx-1"]);
    expect(ctx.fake.stopped).toEqual(["sbx-1"]);
  });
});
