/** The clip cutter with the real ffmpeg on the generated take of recorded-take.ts. */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createLocalStores } from "../lib/storage/stores.ts";
import { createClipCutter, RECORDING_MISSING } from "../lib/transcription/clips.ts";
import { durationSeconds } from "../lib/transcription/ffmpeg.ts";
import type { Walkthrough } from "../lib/walkthrough/schema.ts";
import { hasFfmpeg, storeRecordedTake, TAKE_TOKEN as TOKEN, THREE_ANSWERS as WALKTHROUGH } from "./recorded-take.ts";

const TOOLS = { ffmpegPath: "ffmpeg", ffprobePath: "ffprobe" };
/** Real video encoding: well past Vitest's 5 s default when the rest of the suite runs alongside. */
const FFMPEG_TEST_TIMEOUT_MS = 90_000;

describe.skipIf(!hasFfmpeg())("answer clips from a recorded take", () => {
  let dataDir: string;
  afterEach(() => rm(dataDir, { recursive: true, force: true }));

  it("cuts screen, camera and audio per answer by the stored offsets and marks silence", async () => {
    dataDir = await mkdtemp(join(tmpdir(), "clips-test-"));
    const stores = createLocalStores(dataDir);
    await storeRecordedTake(stores.recordings, dataDir);

    const answers = await createClipCutter({ recordings: stores.recordings, media: stores.media, tools: TOOLS }).cut(TOKEN, WALKTHROUGH);

    expect(answers.map((answer) => answer.status)).toEqual(["pending", "silent", "silent", "not_answered", "not_answered", "not_answered", "not_answered"]);
    const [first, second, third] = answers;
    expect(first?.clips.audio?.key).toBe(`${TOKEN}/q1-audio.mp3`);
    expect(second?.clips.audio).toBeNull();
    const clip = (name: string) => join(dataDir, "media", TOKEN, name);
    expect(await durationSeconds(TOOLS, clip("q1-screen.mp4"))).toBeCloseTo(3, 0);
    expect(await durationSeconds(TOOLS, clip("q1-camera.mp4"))).toBeCloseTo(3, 0);
    expect(await durationSeconds(TOOLS, clip("q2-screen.mp4"))).toBeCloseTo(4, 0);
    expect(third?.durationSeconds).toBeCloseTo(1.5, 0);
    expect(third?.clips.screen).not.toBeNull();
  }, FFMPEG_TEST_TIMEOUT_MS);

  it("joins an answer the candidate came back to with Previous into one clip of both parts", async () => {
    dataDir = await mkdtemp(join(tmpdir(), "clips-test-"));
    const stores = createLocalStores(dataDir);
    await storeRecordedTake(stores.recordings, dataDir);
    const questions: Walkthrough["questions"] = [
      { index: 0, take: 1, shownAtMs: 0, answerStartedAtMs: 500, endedAtMs: 2_000, endReason: "next" },
      { index: 1, take: 1, shownAtMs: 2_000, answerStartedAtMs: 2_500, endedAtMs: 5_000, endReason: "previous" },
      { index: 0, take: 1, shownAtMs: 5_000, answerStartedAtMs: 5_000, endedAtMs: 6_500, endReason: "next" },
      { index: 1, take: 1, shownAtMs: 6_500, answerStartedAtMs: 6_500, endedAtMs: 7_000, endReason: "time_up" },
    ];

    const answers = await createClipCutter({ recordings: stores.recordings, media: stores.media, tools: TOOLS }).cut(TOKEN, { ...WALKTHROUGH, questions });

    const [first, second] = answers;
    expect(first).toMatchObject({ status: "pending", take: 1, startMs: 500, endMs: 6_500, endReason: "next" });
    expect(first?.durationSeconds).toBeCloseTo(3, 0);
    expect(second).toMatchObject({ startMs: 2_500, endMs: 7_000, endReason: "time_up" });
    expect(second?.durationSeconds).toBeCloseTo(3, 0);
    const clip = (name: string) => join(dataDir, "media", TOKEN, name);
    expect(await durationSeconds(TOOLS, clip("q1-camera.mp4"))).toBeCloseTo(3, 0);
    expect(first?.clips.audio?.key).toBe(`${TOKEN}/q1-audio.mp3`);
  }, FFMPEG_TEST_TIMEOUT_MS);

  it("fails answers whose take was never stored, and says when retention deleted it", async () => {
    dataDir = await mkdtemp(join(tmpdir(), "clips-test-"));
    const stores = createLocalStores(dataDir);
    const cutter = createClipCutter({ recordings: stores.recordings, media: stores.media, tools: TOOLS });
    expect((await cutter.cut(TOKEN, WALKTHROUGH))[0]).toMatchObject({ status: "failed", error: RECORDING_MISSING });
    expect((await cutter.cut(TOKEN, { ...WALKTHROUGH, recordingDeletedAt: "2026-10-23T16:40:00.000Z" }))[0]?.error).toMatch(/deleted after the retention period/);
    expect(await cutter.cut(TOKEN, null)).toEqual([]);
  }, FFMPEG_TEST_TIMEOUT_MS);
});
