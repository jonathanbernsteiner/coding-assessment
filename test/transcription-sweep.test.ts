import { afterEach, describe, expect, it } from "vitest";
import { MAX_AUTO_ATTEMPTS, TRANSCRIPTION_STALE_MS, transcribeWalkthrough } from "../lib/services/transcription.ts";
import { GAVE_UP_MESSAGE, retryAction, sweepTranscriptions } from "../lib/services/transcription-sweep.ts";
import type { TranscriptRecord } from "../lib/transcription/record.ts";
import { createTestContext, START, type TestContext } from "./helpers.ts";
import { fakeCutter, fakeTranscriber, submittedInvite, transcriptionDeps } from "./transcription-helpers.ts";

const VERSION = "0123456789abcdef";
const record = (overrides: Partial<TranscriptRecord> = {}): TranscriptRecord => ({
  token: "a".repeat(64),
  walkthroughVersion: VERSION,
  runId: "00000000-0000-4000-8000-000000000001",
  status: "failed",
  startedAt: START.toISOString(),
  finishedAt: null,
  error: null,
  model: "whisper-1",
  questions: [],
  ...overrides,
});
const later = (ms: number) => new Date(START.getTime() + ms);

describe("transcription retry rules", () => {
  it("runs what was never done or was done for another version, and leaves finished ones alone", () => {
    expect(retryAction(null, VERSION, START)).toBe("run");
    expect(retryAction(record({ walkthroughVersion: "fedcba9876543210", status: "ready" }), VERSION, START)).toBe("run");
    expect(retryAction(record({ status: "ready" }), VERSION, START)).toBe("skip");
  });

  it("retries failed and stale runs a few times, then gives up on stale ones", () => {
    expect(retryAction(record({ status: "transcribing" }), VERSION, later(TRANSCRIPTION_STALE_MS - 1))).toBe("skip");
    expect(retryAction(record({ status: "transcribing" }), VERSION, later(TRANSCRIPTION_STALE_MS))).toBe("run");
    expect(retryAction(record({ status: "failed" }), VERSION, START)).toBe("run");
    expect(retryAction(record({ status: "failed", attempt: MAX_AUTO_ATTEMPTS }), VERSION, START)).toBe("skip");
    expect(retryAction(record({ status: "transcribing", attempt: MAX_AUTO_ATTEMPTS }), VERSION, later(TRANSCRIPTION_STALE_MS))).toBe("give_up");
  });
});

describe("transcription sweep", () => {
  let ctx: TestContext;
  afterEach(() => ctx.cleanup());

  it("transcribes a finished walkthrough the trigger missed, one per sweep", async () => {
    ctx = await createTestContext();
    const first = await submittedInvite(ctx);
    const second = await submittedInvite(ctx);
    const clips = fakeCutter(ctx);
    const deps = transcriptionDeps(ctx, { clips });
    expect(await sweepTranscriptions(deps)).toMatchObject({ checked: 2, gaveUp: 0 });
    expect(await sweepTranscriptions(deps)).toMatchObject({ checked: 2 });
    expect([...clips.calls].sort()).toEqual([first, second].sort());
    expect(await sweepTranscriptions(deps)).toEqual({ checked: 2, ran: null, gaveUp: 0 });
  });

  it("counts tries, stops after the last one, and marks a run that never ended as failed", async () => {
    ctx = await createTestContext();
    const token = await submittedInvite(ctx);
    const failing = transcriptionDeps(ctx, { transcriber: fakeTranscriber(new Error("provider down")) });
    await transcribeWalkthrough(failing, token, "auto");
    await sweepTranscriptions(failing);
    await sweepTranscriptions(failing);
    expect((await ctx.transcripts.get(token))?.attempt).toBe(MAX_AUTO_ATTEMPTS);
    expect((await sweepTranscriptions(failing)).ran).toBeNull();

    const stuck = await ctx.transcripts.get(token);
    if (stuck === null) throw new Error("No record");
    await ctx.transcripts.finish({ ...stuck, status: "transcribing" });
    ctx.clock.advance(TRANSCRIPTION_STALE_MS);
    expect(await sweepTranscriptions(failing)).toMatchObject({ ran: null, gaveUp: 1 });
    expect(await ctx.transcripts.get(token)).toMatchObject({ status: "failed", error: GAVE_UP_MESSAGE });
  });

  it("starts over at the first try when transcribed again by hand", async () => {
    ctx = await createTestContext();
    const token = await submittedInvite(ctx);
    const deps = transcriptionDeps(ctx);
    await transcribeWalkthrough(deps, token, "auto");
    expect((await transcribeWalkthrough(deps, token, "force")).record.attempt).toBe(1);
  });
});
