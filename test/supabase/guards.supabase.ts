/** The services on Supabase stores: double boot and double submit start one sandbox and collect once. */
import { afterEach, describe, expect, it } from "vitest";
import { bootWorkspace, submitAssessment } from "../../lib/services/index.ts";
import type { TestContext } from "../helpers.ts";
import { GIT_LOG, NOTES, TARBALL } from "../helpers.ts";
import { createSupabaseTestContext } from "./context.ts";

const PARALLEL = 5;
/** Keeps every boot in flight long enough for the others to arrive. */
const CREATE_DELAY_MS = 300;

describe("double clicks against Supabase", () => {
  let ctx: TestContext;
  afterEach(() => ctx.cleanup());

  it("boots one workspace however many boots arrive at once", async () => {
    ctx = await createSupabaseTestContext({ createDelayMs: CREATE_DELAY_MS });
    const invite = await ctx.newInvite();
    const results = await Promise.all(Array.from({ length: PARALLEL }, () => bootWorkspace(ctx.deps, invite.token)));
    expect(ctx.fake.created).toEqual(["sbx-1"]);
    expect(results.some((result) => result.state.status === "active")).toBe(true);
    expect((await ctx.deps.invites.findByToken(invite.token))?.state.status).toBe("active");
  });

  it("collects and stores one submission however many submits arrive at once", async () => {
    ctx = await createSupabaseTestContext();
    const invite = await ctx.newInvite();
    await bootWorkspace(ctx.deps, invite.token);
    await Promise.all(Array.from({ length: PARALLEL }, () => submitAssessment(ctx.deps, invite.token, "candidate")));
    expect(ctx.fake.collected).toEqual(["sbx-1"]);
    expect(ctx.fake.stopped).toEqual(["sbx-1"]);
    const stored = await ctx.deps.invites.findByToken(invite.token);
    if (stored?.state.status !== "submitted" || stored.state.submission === null) throw new Error("Not submitted with files");
    const { submission } = stored.state;
    expect((await ctx.deps.artifacts.get(submission.notes?.key ?? ""))?.toString("utf8")).toBe(NOTES);
    expect((await ctx.deps.artifacts.get(submission.gitLog.key))?.toString("utf8")).toBe(GIT_LOG);
    expect(await ctx.deps.artifacts.get(submission.tarball.key)).toEqual(TARBALL);
  });
});
