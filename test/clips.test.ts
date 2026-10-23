/**
 * The clip cutter with the real ffmpeg: a generated 12 second take (screen with 4 s of tone,
 * then silence, plus a camera track), split into chunks like the browser uploads them, cut
 * into answers by their offsets.
 */
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { RecordingStore } from "../lib/storage/recording-store.ts";
import { createLocalStores } from "../lib/storage/stores.ts";
import { createClipCutter, RECORDING_MISSING } from "../lib/transcription/clips.ts";
import { durationSeconds } from "../lib/transcription/ffmpeg.ts";
import type { RecordingTrack, Walkthrough } from "../lib/walkthrough/schema.ts";

const TOOLS = { ffmpegPath: "ffmpeg", ffprobePath: "ffprobe" };
const TOKEN = "c".repeat(64);
const CHUNK_BYTES = 4096;
const START = "2026-10-23T16:40:00.000Z";

function hasFfmpeg(): boolean {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

const WALKTHROUGH: Walkthrough = {
  status: "submitted",
  recordedAt: START,
  submittedAt: START,
  recordingDeletedAt: null,
  takes: [{ number: 1, clientId: "00000000-0000-4000-8000-000000000001", startedAt: START, mimeTypes: { screen: "video/webm", camera: "video/webm" } }],
  questions: [
    { index: 0, take: 1, shownAtMs: 0, answerStartedAtMs: 500, endedAtMs: 3_500, endReason: "next" },
    { index: 1, take: 1, shownAtMs: 3_500, answerStartedAtMs: 6_000, endedAtMs: 10_000, endReason: "time_up" },
    { index: 2, take: 1, shownAtMs: 10_000, answerStartedAtMs: 10_500, endedAtMs: null, endReason: "interrupted" },
  ],
};

function makeTrack(path: string, track: RecordingTrack): void {
  const audio = track === "screen" ? ["-f", "lavfi", "-i", "sine=frequency=440:duration=4:sample_rate=48000,apad=whole_dur=12", "-c:a", "libopus"] : [];
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=s=320x240:r=10:d=12", ...audio, "-c:v", "libvpx", "-b:v", "100k", "-shortest", path]);
}

async function uploadAsChunks(recordings: RecordingStore, path: string, track: RecordingTrack): Promise<void> {
  const bytes = await readFile(path);
  for (let seq = 0; seq * CHUNK_BYTES < bytes.length; seq += 1) {
    await recordings.putChunk(TOKEN, { take: 1, track, seq }, bytes.subarray(seq * CHUNK_BYTES, (seq + 1) * CHUNK_BYTES));
  }
}

describe.skipIf(!hasFfmpeg())("answer clips from a recorded take", () => {
  let dataDir: string;
  afterEach(() => rm(dataDir, { recursive: true, force: true }));

  it("cuts screen, camera and audio per answer by the stored offsets and marks silence", async () => {
    dataDir = await mkdtemp(join(tmpdir(), "clips-test-"));
    const stores = createLocalStores(dataDir);
    for (const track of ["screen", "camera"] as const) {
      makeTrack(join(dataDir, `${track}.webm`), track);
      await uploadAsChunks(stores.recordings, join(dataDir, `${track}.webm`), track);
    }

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
  });

  it("fails answers whose take was never stored, and says when retention deleted it", async () => {
    dataDir = await mkdtemp(join(tmpdir(), "clips-test-"));
    const stores = createLocalStores(dataDir);
    const cutter = createClipCutter({ recordings: stores.recordings, media: stores.media, tools: TOOLS });
    expect((await cutter.cut(TOKEN, WALKTHROUGH))[0]).toMatchObject({ status: "failed", error: RECORDING_MISSING });
    expect((await cutter.cut(TOKEN, { ...WALKTHROUGH, recordingDeletedAt: START }))[0]?.error).toMatch(/deleted after the retention period/);
    expect(await cutter.cut(TOKEN, null)).toEqual([]);
  });
});
