/** The 24 hour test run cleanup against real tables and Storage: everything of the run goes, candidates stay. */
import { afterEach, describe, expect, it } from "vitest";
import { TEST_RUN_LIFETIME_MS } from "../../lib/invite/test-run.ts";
import { createTestRun, deleteExpiredTestRuns } from "../../lib/services/test-runs.ts";
import type { TestContext } from "../helpers.ts";
import { cleanupDepsOf, EVERYTHING_STORED, finishedRun, NOTHING_STORED, storedFor } from "../test-run-helpers.ts";
import { createSupabaseTestContext } from "./context.ts";

describe("test run cleanup on Supabase", () => {
  let ctx: TestContext;
  afterEach(() => ctx.cleanup());

  it("deletes a test run older than 24 hours with its files and transcript, and keeps a candidate's", async () => {
    ctx = await createSupabaseTestContext();
    const run = await createTestRun(ctx.deps, "library-loans");
    await finishedRun(ctx, run.token);
    const candidate = await ctx.newInvite();
    await finishedRun(ctx, candidate.token);
    expect(await storedFor(ctx, run.token)).toEqual(EVERYTHING_STORED);

    ctx.clock.advance(TEST_RUN_LIFETIME_MS);
    const result = await deleteExpiredTestRuns(cleanupDepsOf(ctx));
    expect(result.failed).toBe(0);
    expect(result.deleted).toBeGreaterThanOrEqual(1);
    expect(await storedFor(ctx, run.token)).toEqual(NOTHING_STORED);
    expect(await storedFor(ctx, candidate.token)).toEqual(EVERYTHING_STORED);
    await expect(ctx.deps.invites.delete(run.token)).resolves.toBeUndefined();
    await expect(ctx.transcripts.delete(run.token)).resolves.toBeUndefined();
  });
});
