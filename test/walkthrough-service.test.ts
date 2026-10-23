import { afterEach, describe, expect, it } from "vitest";
import type { Invite } from "../lib/invite/schema.ts";
import {
  bootWorkspace,
  deleteExpiredRecordings,
  recordWalkthroughEvent,
  storeRecordingChunk,
  submitAssessment,
  WalkthroughClosedError,
  WalkthroughConflictError,
  walkthroughProgress,
} from "../lib/services/index.ts";
import { createTestContext, type TestContext } from "./helpers.ts";
import { startTakeEvent } from "./walkthrough-helpers.ts";

const MONTH_MS = 31 * 24 * 60 * 60 * 1_000;
const CHUNK = Buffer.from("webm bytes");

let ctx: TestContext;
afterEach(() => ctx.cleanup());

async function submittedInvite(): Promise<Invite> {
  const invite = await ctx.newInvite();
  await bootWorkspace(ctx.deps, invite.token);
  return submitAssessment(ctx.deps, invite.token, "candidate");
}

describe("walkthrough service", () => {
  it("opens only after the submit", async () => {
    ctx = await createTestContext();
    const invite = await ctx.newInvite();
    await expect(walkthroughProgress(ctx.deps, invite.token)).rejects.toBeInstanceOf(WalkthroughClosedError);
    await expect(recordWalkthroughEvent(ctx.deps, invite.token, startTakeEvent(0))).rejects.toBeInstanceOf(
      WalkthroughClosedError,
    );
  });

  it("saves events on the invite and survives a reload of the record page", async () => {
    ctx = await createTestContext();
    const { token } = await submittedInvite();
    expect(await walkthroughProgress(ctx.deps, token)).toEqual({ status: "not_started", take: null, nextIndex: 0 });

    await recordWalkthroughEvent(ctx.deps, token, startTakeEvent(0));
    await recordWalkthroughEvent(ctx.deps, token, { type: "question_shown", take: 1, index: 0, atMs: 100 });
    await recordWalkthroughEvent(ctx.deps, token, { type: "answer_started", take: 1, index: 0, atMs: 20_100 });

    const resumed = await recordWalkthroughEvent(ctx.deps, token, startTakeEvent(1));
    expect(resumed).toEqual({ status: "recording", take: 2, nextIndex: 1 });
    const stored = await ctx.deps.invites.findByToken(token);
    expect(stored?.state).toMatchObject({ walkthrough: { takes: [{ number: 1 }, { number: 2 }] } });
  });

  it("refuses an event that does not fit, with the reason kept for the log", async () => {
    ctx = await createTestContext();
    const { token } = await submittedInvite();
    await recordWalkthroughEvent(ctx.deps, token, startTakeEvent(0));
    const event = { type: "question_shown", take: 1, index: 4, atMs: 0 } as const;
    await expect(recordWalkthroughEvent(ctx.deps, token, event)).rejects.toMatchObject({
      name: "WalkthroughConflictError",
      reason: expect.stringMatching(/Question 5 is not the next question/),
    });
  });

  it("stores chunks only for a take that exists while recording", async () => {
    ctx = await createTestContext();
    const { token } = await submittedInvite();
    const chunk = { take: 1, track: "screen", seq: 0 } as const;
    await expect(storeRecordingChunk(ctx.deps, token, chunk, CHUNK)).rejects.toBeInstanceOf(WalkthroughConflictError);

    await recordWalkthroughEvent(ctx.deps, token, startTakeEvent(0));
    await storeRecordingChunk(ctx.deps, token, chunk, CHUNK);
    await storeRecordingChunk(ctx.deps, token, chunk, CHUNK);
    await storeRecordingChunk(ctx.deps, token, { take: 1, track: "camera", seq: 0 }, CHUNK);
    await expect(storeRecordingChunk(ctx.deps, token, { ...chunk, take: 2 }, CHUNK)).rejects.toBeInstanceOf(
      WalkthroughConflictError,
    );
    await expect(storeRecordingChunk(ctx.deps, token, chunk, Buffer.alloc(0))).rejects.toBeInstanceOf(
      WalkthroughConflictError,
    );

    expect(await ctx.deps.recordings.listChunks(token)).toEqual([
      { take: 1, track: "camera", seq: 0, bytes: CHUNK.byteLength },
      { take: 1, track: "screen", seq: 0, bytes: CHUNK.byteLength },
    ]);
    expect((await ctx.deps.recordings.getChunk(token, chunk))?.toString()).toBe("webm bytes");
  });
});

describe("recording retention", () => {
  it("deletes recordings older than six months and keeps newer ones", async () => {
    ctx = await createTestContext();
    const old = await submittedInvite();
    await recordWalkthroughEvent(ctx.deps, old.token, startTakeEvent(0));
    await storeRecordingChunk(ctx.deps, old.token, { take: 1, track: "screen", seq: 0 }, CHUNK);

    ctx.clock.advance(2 * MONTH_MS);
    const recent = await submittedInvite();
    await recordWalkthroughEvent(ctx.deps, recent.token, startTakeEvent(0));
    await storeRecordingChunk(ctx.deps, recent.token, { take: 1, track: "screen", seq: 0 }, CHUNK);

    ctx.clock.advance(5 * MONTH_MS);
    expect(await deleteExpiredRecordings(ctx.deps)).toEqual({ checked: 2, deleted: 1, failed: 0 });
    expect(await ctx.deps.recordings.listChunks(old.token)).toEqual([]);
    expect(await ctx.deps.recordings.listChunks(recent.token)).toHaveLength(1);
    const marked = await ctx.deps.invites.findByToken(old.token);
    expect(marked?.state).toMatchObject({ walkthrough: { recordingDeletedAt: ctx.clock.now().toISOString() } });

    expect(await deleteExpiredRecordings(ctx.deps)).toEqual({ checked: 2, deleted: 0, failed: 0 });
  });
});
