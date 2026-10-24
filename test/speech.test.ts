/**
 * The speech check before the transcriber: the rule on made-up levels, then the real ffmpeg on
 * synthetic audio only: generated noise.
 */
import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { LEVEL_WINDOW_SECONDS, speechBandLevelsDb } from "../lib/transcription/ffmpeg.ts";
import { hasSpeech, LOUD_SPEECH_DB, MIN_SPEECH_SECONDS, QUIETEST_SPEECH_DB, speechSeconds, voiceThresholdDb } from "../lib/transcription/speech.ts";
import { hasFfmpeg, roomNoise } from "./recorded-take.ts";

const WINDOW = 0.05;
const repeat = (level: number, windows: number): number[] => Array.from({ length: windows }, () => level);
/** A quiet room: 2 s at the floor of -60 dB. */
const ROOM = repeat(-60, 40);

describe("speech check on loudness per window", () => {
  it("sets the bar 15 dB above the room's floor, between the quietest and the loud bound", () => {
    expect(voiceThresholdDb([...ROOM, ...repeat(-20, 4)])).toBe(-45);
    expect(voiceThresholdDb(repeat(Number.NEGATIVE_INFINITY, 40))).toBe(QUIETEST_SPEECH_DB);
    expect(voiceThresholdDb(repeat(-18, 40))).toBe(LOUD_SPEECH_DB);
  });

  it("counts voice in runs of a syllable, never single window bumps", () => {
    const bumps = [...ROOM, ...Array.from({ length: 20 }, (_, index) => (index % 2 === 0 ? -35 : -60))];
    expect(speechSeconds(bumps, WINDOW)).toBe(0);
    expect(speechSeconds([...ROOM, -40, -40, -60, -40, -40, -40], WINDOW)).toBeCloseTo(0.25);
  });

  it("needs about a short word of voice in the whole answer", () => {
    const windows = Math.round(MIN_SPEECH_SECONDS / WINDOW);
    expect(hasSpeech([...ROOM, ...repeat(-40, windows)], WINDOW)).toBe(true);
    expect(hasSpeech([...ROOM, ...repeat(-40, windows - 1)], WINDOW)).toBe(false);
    expect(hasSpeech([], WINDOW)).toBe(false);
  });

  it("takes a steady loud sound for voice even though it is its own floor", () => {
    expect(hasSpeech(repeat(-20, 40), WINDOW)).toBe(true);
  });
});

const ROOM_NOISE = roomNoise(17, 16_000);
const MP3 = ["-ac", "1", "-ar", "16000", "-c:a", "libmp3lame", "-b:a", "32k"];

function generate(dir: string, name: string, args: readonly string[]): string {
  const path = join(dir, `${name}.mp3`);
  execFileSync("ffmpeg", ["-v", "error", "-y", ...args, ...MP3, path]);
  return path;
}

const lavfi = (graph: string) => ["-f", "lavfi", "-i", graph];

describe.skipIf(!hasFfmpeg())("speech check on generated audio", () => {
  let dir = "";
  const tools = { ffmpegPath: "ffmpeg", ffprobePath: "ffprobe" };
  const speechIn = async (file: string) => hasSpeech(await speechBandLevelsDb(tools, file), LEVEL_WINDOW_SECONDS);
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "speech-check-"));
  });
  afterAll(() => rm(dir, { recursive: true, force: true }));

  it("reads one level per window, digital silence as minus infinity", async () => {
    const levels = await speechBandLevelsDb(tools, generate(dir, "silence", lavfi("anullsrc=r=16000:cl=mono:d=5")));
    expect(levels.length).toBeGreaterThanOrEqual(5 / LEVEL_WINDOW_SECONDS);
    expect(levels.every((level) => level === Number.NEGATIVE_INFINITY)).toBe(true);
    expect(hasSpeech(levels, LEVEL_WINDOW_SECONDS)).toBe(false);
  });

  it("finds no speech in quiet room noise or a low rumble", async () => {
    expect(await speechIn(generate(dir, "room", lavfi(ROOM_NOISE)))).toBe(false);
    expect(await speechIn(generate(dir, "rumble", lavfi("anoisesrc=color=brown:amplitude=0.02:duration=16:sample_rate=16000:seed=7")))).toBe(false);
  });

  it("refuses to guess when ffmpeg prints no levels", async () => {
    const fake = { run: async () => ({ stdout: "", stderr: "" }) };
    await expect(speechBandLevelsDb(fake, "q1-audio.mp3")).rejects.toThrow(/Could not measure the loudness of q1-audio\.mp3/);
  });
});
