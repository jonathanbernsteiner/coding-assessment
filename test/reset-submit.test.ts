import { afterEach, describe, expect, it } from "vitest";
import type { Invite } from "../lib/invite/schema.ts";
import { MINUTE_MS } from "../lib/invite/timer.ts";
import { CLOSING_NOTICES, NO_WORKSPACE_ERROR, resetWorkspace, submitAssessment, USER_MESSAGES } from "../lib/services/index.ts";
import { bootAndEnter, createTestContext, GIT_LOG, gone, NOTES, START, TARBALL, type TestContext, TIME_LIMIT_MS } from "./helpers.ts";

let ctx: TestContext;
afterEach(() => ctx.cleanup());

async function bootedInvite(): Promise<Invite> {
  const invite = await ctx.newInvite();
  return bootAndEnter(ctx.deps, invite.token);
}

async function artifact(key: string | undefined): Promise<string | undefined> {
  return key === undefined ? undefined : (await ctx.deps.artifacts.get(key))?.toString();
}

describe("reset", () => {
  it("replaces the sandbox and keeps the clock running", async () => {
    ctx = await createTestContext();
    const invite = await bootedInvite();
    ctx.clock.advance(12 * MINUTE_MS);
    const reset = await resetWorkspace(ctx.deps, invite.token);

    expect(ctx.fake.stopped).toEqual(["sbx-1"]);
    // A desktop editor on the old workspace reads why it drops, in its terminal.
    expect(ctx.fake.notices).toEqual([CLOSING_NOTICES.reset]);
    expect(ctx.fake.created).toEqual(["sbx-1", "sbx-2"]);
    expect(reset.state).toMatchObject({ status: "active", startedAt: START.toISOString(), workspace: { sandboxId: "sbx-2" } });
  });

  it("does nothing once time is up", async () => {
    ctx = await createTestContext();
    const invite = await bootedInvite();
    ctx.clock.advance(TIME_LIMIT_MS);
    const after = await resetWorkspace(ctx.deps, invite.token);
    expect(after).toEqual(invite);
    expect(await ctx.deps.invites.findByToken(invite.token)).toEqual(invite);
    expect(ctx.fake.created).toHaveLength(1);
    expect(ctx.fake.stopped).toEqual([]);
  });

  it("leaves the invite active without a workspace when the new sandbox fails", async () => {
    ctx = await createTestContext({ createFailures: [undefined, new Error("quota")] });
    const invite = await bootedInvite();
    const reset = await resetWorkspace(ctx.deps, invite.token);
    expect(reset.state).toMatchObject({ status: "active", workspace: null, lastError: USER_MESSAGES.resetFailed });

    const submitted = await submitAssessment(ctx.deps, invite.token, "candidate");
    expect(submitted.state).toMatchObject({ status: "submitted", submission: null, collectionError: NO_WORKSPACE_ERROR });
  });
});

describe("submit", () => {
  it("stores NOTES.md, the git log and the tarball, then stops the sandbox", async () => {
    ctx = await createTestContext();
    const invite = await bootedInvite();
    ctx.clock.advance(20 * MINUTE_MS);
    const submitted = await submitAssessment(ctx.deps, invite.token, "candidate");

    if (submitted.state.status !== "submitted") throw new Error("expected a submitted invite");
    const { submission } = submitted.state;
    expect(submitted.state).toMatchObject({ reason: "candidate", collectionError: null, submittedAt: "2026-10-23T16:20:00.000Z" });
    expect(await artifact(submission?.notes?.key)).toBe(NOTES);
    expect(await artifact(submission?.gitLog.key)).toBe(GIT_LOG);
    expect(submission?.tarball.bytes).toBe(TARBALL.byteLength);
    expect(ctx.fake.stopped).toEqual(["sbx-1"]);
    expect(ctx.fake.notices).toEqual([CLOSING_NOTICES.submitted]);
  });

  it("stores null notes when NOTES.md is missing", async () => {
    ctx = await createTestContext({ notes: null });
    const invite = await bootedInvite();
    const submitted = await submitAssessment(ctx.deps, invite.token, "candidate");
    expect(submitted.state).toMatchObject({ status: "submitted", submission: { notes: null } });
  });

  it("collects only once on a double click", async () => {
    ctx = await createTestContext();
    const invite = await bootedInvite();
    await Promise.all([
      submitAssessment(ctx.deps, invite.token, "candidate"),
      submitAssessment(ctx.deps, invite.token, "candidate"),
    ]);
    expect(ctx.fake.collected).toEqual(["sbx-1"]);
    expect((await ctx.deps.invites.findByToken(invite.token))?.state.status).toBe("submitted");
  });

  it("keeps the workspace running and asks to retry when saving fails", async () => {
    ctx = await createTestContext({ collectFailures: [new Error("network")] });
    const invite = await bootedInvite();
    const failed = await submitAssessment(ctx.deps, invite.token, "candidate");
    expect(failed.state).toMatchObject({ status: "active", lastError: USER_MESSAGES.submitFailed });
    expect(ctx.fake.stopped).toEqual([]);

    const retried = await submitAssessment(ctx.deps, invite.token, "candidate");
    expect(retried.state.status).toBe("submitted");
  });

  it("ends the submission without files when the sandbox is already gone", async () => {
    ctx = await createTestContext({ collectFailures: [gone()] });
    const invite = await bootedInvite();
    const submitted = await submitAssessment(ctx.deps, invite.token, "candidate");
    expect(submitted.state).toMatchObject({ status: "submitted", submission: null, collectionError: expect.stringMatching(/gone/) });
  });
});
