/** The clip cutter with the real ffmpeg on the generated take of recorded-take.ts. */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createLocalStores } from "../lib/storage/stores.ts";
import { createClipCutter, RECORDING_MISSING } from "../lib/transcription/clips.ts";
import { durationSeconds } from "../lib/transcription/ffmpeg.ts";
import { NO_CLIPS } from "../lib/transcription/types.ts";
import type { Walkthrough } from "../lib/walkthrough/schema.ts";
import { hasFfmpeg, storeRecordedTake, TAKE_TOKEN as TOKEN, THREE_ANSWERS as WALKTHROUGH, TWO_PART_ANSWERS } from "./recorded-take.ts";
import { QUESTION_COUNT } from "./challenge.ts";

const TOOLS = { ffmpegPath: "ffmpeg", ffprobePath: "ffprobe" };
/** Real video encoding: well past Vitest's 5 s default when the rest of the suite runs alongside. */
const FFMPEG_TEST_TIMEOUT_MS = 90_000;

describe.skipIf(!hasFfmpeg())("answer clips from a recorded take", () => {
  let dataDir: string;
  afterEach(() => rm(dataDir, { recursive: true, force: true }));

  it("cuts screen, camera and audio per answer by the stored offsets and marks room noise as silence", async () => {
    dataDir = await mkdtemp(join(tmpdir(), "clips-test-"));
    const stores = createLocalStores(dataDir);
    await storeRecordedTake(stores.recordings, dataDir);

    const answers = await createClipCutter({ recordings: stores.recordings, media: stores.media, tools: TOOLS }).cut(TOKEN, WALKTHROUGH, QUESTION_COUNT);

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
    const answers = await createClipCutter({ recordings: stores.recordings, media: stores.media, tools: TOOLS }).cut(TOKEN, TWO_PART_ANSWERS, QUESTION_COUNT);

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
    expect((await cutter.cut(TOKEN, WALKTHROUGH, QUESTION_COUNT))[0]).toMatchObject({ status: "failed", error: RECORDING_MISSING });
    expect((await cutter.cut(TOKEN, { ...WALKTHROUGH, recordingDeletedAt: "2026-10-23T16:40:00.000Z" }, QUESTION_COUNT))[0]?.error).toMatch(/deleted after the retention period/);
    expect(await cutter.cut(TOKEN, null, QUESTION_COUNT)).toEqual([]);
  }, FFMPEG_TEST_TIMEOUT_MS);

  it("leaves an answer that starts after its take's video ended without video, and the others intact", async () => {
    // A reload right after an answer started, before any of it was uploaded: the take holds nothing of the answer.
    dataDir = await mkdtemp(join(tmpdir(), "clips-test-"));
    const stores = createLocalStores(dataDir);
    await storeRecordedTake(stores.recordings, dataDir);
    const [first, second] = WALKTHROUGH.questions;
    if (first === undefined || second === undefined) throw new Error("fixture changed");
    const late = { index: 2, take: 1, shownAtMs: 11_000, answerStartedAtMs: 30_000, endedAtMs: null, endReason: "interrupted" as const };
    const walkthrough: Walkthrough = { ...WALKTHROUGH, questions: [first, second, late] };

    const answers = await createClipCutter({ recordings: stores.recordings, media: stores.media, tools: TOOLS }).cut(TOKEN, walkthrough, QUESTION_COUNT);

    expect(answers.map((answer) => answer.status).slice(0, 3)).toEqual(["pending", "silent", "failed"]);
    expect(answers[2]).toMatchObject({ clips: NO_CLIPS, durationSeconds: null });
  }, FFMPEG_TEST_TIMEOUT_MS);
});
