import { afterEach, describe, expect, it } from "vitest";
import { MissingApiKeyError } from "../lib/model-access/openai.ts";
import { walkthroughVersionOf } from "../lib/review/identity.ts";
import { InviteNotFoundError } from "../lib/services/errors.ts";
import { NotTranscribableError, reviewerMessage, TRANSCRIPTION_STALE_MS, transcribeWalkthrough } from "../lib/services/transcription.ts";
import { hasStatus } from "../lib/invite/schema.ts";
import { MediaToolError } from "../lib/transcription/ffmpeg.ts";
import type { TranscriptRecord } from "../lib/transcription/record.ts";
import { createTestContext, type TestContext } from "./helpers.ts";
import { fakeCutter, fakeTranscriber, submittedInvite, transcriptionDeps } from "./transcription-helpers.ts";

let ctx: TestContext;
afterEach(() => ctx.cleanup());

const RUN_IDS = ["00000000-0000-4000-8000-00000000000a", "00000000-0000-4000-8000-00000000000b", "00000000-0000-4000-8000-00000000000c"];

describe("transcription service", () => {
  it("cuts and transcribes every answer of a finished walkthrough", async () => {
    ctx = await createTestContext();
    const token = await submittedInvite(ctx);
    const transcriber = fakeTranscriber();
    const { ran, record } = await transcribeWalkthrough(transcriptionDeps(ctx, { transcriber }), token, "auto");
    expect(ran).toBe(true);
    expect(record).toMatchObject({ token, status: "ready", error: null, model: "fake-transcriber" });
    expect(record.questions.map((answer) => answer.status)).toEqual(["transcribed", "silent", "transcribed", "transcribed"]);
    expect(record.questions[0]).toMatchObject({ text: "Answer 1.", segments: [{ startSeconds: 0, endSeconds: 29, text: "Answer 1." }] });
    expect(transcriber.calls).toHaveLength(3);
    expect(await ctx.transcripts.get(token)).toEqual(record);
  });

  it("does a walkthrough once: a resent trigger changes nothing", async () => {
    ctx = await createTestContext();
    const token = await submittedInvite(ctx);
    const clips = fakeCutter(ctx);
    const transcriber = fakeTranscriber();
    const deps = transcriptionDeps(ctx, { clips, transcriber });
    const first = await transcribeWalkthrough(deps, token, "auto");
    expect(await transcribeWalkthrough(deps, token, "auto")).toEqual({ ran: false, record: first.record });
    expect(clips.calls).toHaveLength(1);
    expect(transcriber.calls).toHaveLength(3);
  });

  it("replaces the one stored record on a redo by hand", async () => {
    ctx = await createTestContext();
    const token = await submittedInvite(ctx);
    const ids = [...RUN_IDS];
    const deps = transcriptionDeps(ctx, { newRunId: () => ids.shift() ?? "" });
    const first = await transcribeWalkthrough(deps, token, "auto");
    const again = await transcribeWalkthrough(deps, token, "force");
    expect(again.ran).toBe(true);
    expect(again.record.runId).not.toBe(first.record.runId);
    expect(await ctx.transcripts.list()).toEqual([again.record]);
  });

  it("does it again by itself when the walkthrough changed", async () => {
    ctx = await createTestContext();
    const token = await submittedInvite(ctx);
    const clips = fakeCutter(ctx);
    const deps = transcriptionDeps(ctx, { clips });
    const { record } = await transcribeWalkthrough(deps, token, "auto");
    await ctx.transcripts.claim({ ...record, walkthroughVersion: "0".repeat(16) }, () => true);
    expect((await transcribeWalkthrough(deps, token, "auto")).ran).toBe(true);
    const invite = await ctx.deps.invites.findByToken(token);
    if (invite === null || !hasStatus(invite, "submitted")) throw new Error("not submitted");
    expect((await ctx.transcripts.get(token))?.walkthroughVersion).toBe(walkthroughVersionOf(invite));
    expect(clips.calls).toHaveLength(2);
  });

  it("keeps the clips when the transcriber fails, says why, and retries on the next trigger", async () => {
    ctx = await createTestContext();
    const token = await submittedInvite(ctx);
    const failing = transcriptionDeps(ctx, { transcriber: fakeTranscriber(new MissingApiKeyError()) });
    const { record } = await transcribeWalkthrough(failing, token, "auto");
    expect(record.status).toBe("failed");
    expect(record.error).toMatch(/OPENAI_API_KEY is not set/);
    expect(record.questions[0]?.clips.audio).not.toBeNull();
    expect(record.questions[0]?.status).toBe("pending");
    expect((await transcribeWalkthrough(transcriptionDeps(ctx), token, "auto")).record.status).toBe("ready");
  });

  it("records a failed cut with the media error", async () => {
    ctx = await createTestContext();
    const token = await submittedInvite(ctx);
    const deps = transcriptionDeps(ctx, { clips: fakeCutter(ctx, new MediaToolError("ffmpeg is not installed. Install ffmpeg or set FFMPEG_PATH and FFPROBE_PATH.")) });
    const { record } = await transcribeWalkthrough(deps, token, "auto");
    expect(record).toMatchObject({ status: "failed", questions: [] });
    expect(record.error).toMatch(/ffmpeg is not installed/);
  });

  it("leaves a running transcription alone until it goes stale", async () => {
    ctx = await createTestContext();
    const token = await submittedInvite(ctx);
    const deps = transcriptionDeps(ctx);
    const { record } = await transcribeWalkthrough(deps, token, "auto");
    const running: TranscriptRecord = { ...record, status: "transcribing", startedAt: ctx.clock.now().toISOString() };
    await ctx.transcripts.claim(running, () => true);
    expect((await transcribeWalkthrough(deps, token, "auto")).ran).toBe(false);
    ctx.clock.advance(TRANSCRIPTION_STALE_MS);
    expect((await transcribeWalkthrough(deps, token, "auto")).ran).toBe(true);
  });

  it("never lets an overtaken run overwrite the newer record", async () => {
    ctx = await createTestContext();
    const token = await submittedInvite(ctx);
    const { record } = await transcribeWalkthrough(transcriptionDeps(ctx), token, "auto");
    const newer: TranscriptRecord = { ...record, runId: "00000000-0000-4000-8000-0000000000ff", status: "transcribing" };
    await ctx.transcripts.claim(newer, () => true);
    expect(await ctx.transcripts.finish({ ...record, error: "stale run" })).toBe(false);
    expect((await ctx.transcripts.get(token))?.runId).toBe(newer.runId);
  });

  it("refuses unknown invites and invites without a walkthrough", async () => {
    ctx = await createTestContext();
    const token = await submittedInvite(ctx, 0);
    await expect(transcribeWalkthrough(transcriptionDeps(ctx), "f".repeat(64), "force")).rejects.toBeInstanceOf(InviteNotFoundError);
    await expect(transcribeWalkthrough(transcriptionDeps(ctx), token, "force")).rejects.toBeInstanceOf(NotTranscribableError);
  });

  it("shows reviewers known errors as written and hides unexpected ones", () => {
    expect(reviewerMessage(new MediaToolError("ffmpeg failed: moov atom not found"))).toMatch(/moov atom/);
    expect(reviewerMessage(new Error("ECONNRESET at 10.0.0.1"))).toMatch(/Transcription failed unexpectedly/);
  });
});
