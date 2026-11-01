/**
 * A generated 12 second take (screen with 4 s of tone over room noise, then room noise only, plus
 * a camera track), split into chunks like the browser uploads them, and a walkthrough with three
 * answers in it.
 */
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { RecordingStore } from "../lib/storage/recording-store.ts";
import type { RecordingTrack, Walkthrough } from "../lib/walkthrough/schema.ts";

export const TAKE_TOKEN = "c".repeat(64);
const CHUNK_BYTES = 4096;
const START = "2026-10-23T16:40:00.000Z";

export function hasFfmpeg(): boolean {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

export const THREE_ANSWERS: Walkthrough = {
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

/** Question 1 answered in two parts (the candidate went back with Previous), question 2 around it. */
export const TWO_PART_ANSWERS: Walkthrough = {
  ...THREE_ANSWERS,
  questions: [
    { index: 0, take: 1, shownAtMs: 0, answerStartedAtMs: 500, endedAtMs: 2_000, endReason: "next" },
    { index: 1, take: 1, shownAtMs: 2_000, answerStartedAtMs: 2_500, endedAtMs: 5_000, endReason: "previous" },
    { index: 0, take: 1, shownAtMs: 5_000, answerStartedAtMs: 5_000, endedAtMs: 6_500, endReason: "next" },
    { index: 1, take: 1, shownAtMs: 6_500, answerStartedAtMs: 6_500, endedAtMs: 7_000, endReason: "time_up" },
  ],
};

/**
 * A lavfi graph of a quiet room as a laptop microphone hears it: a hiss drifting between -70 and
 * -60 dB in the speech band, and a short knock (one 50 ms window at about -39 dB) every 0.9 s.
 * Whisper writes "Thank you for watching!" for this.
 */
export function roomNoise(seconds: number, sampleRate: number, label = "out0"): string {
  return [
    `anoisesrc=color=pink:amplitude=0.006:duration=${seconds}:sample_rate=${sampleRate}:seed=7,volume='1+0.5*sin(2*PI*0.37*t)':eval=frame[hiss]`,
    `aevalsrc=exprs='if(lt(mod(t,0.9),0.015),0.03*sin(2*PI*700*t),0)':s=${sampleRate}:d=${seconds}[knocks]`,
    `[hiss][knocks]amix=inputs=2:normalize=0[${label}]`,
  ].join(";");
}

const SCREEN_AUDIO = `sine=frequency=440:duration=4:sample_rate=48000,apad=whole_dur=12[tone];${roomNoise(12, 48_000, "room")};[tone][room]amix=inputs=2:normalize=0[out0]`;
/** What a microphone routed through Web Audio records once it ended: a sound track of zeros. */
const DIGITAL_SILENCE = "anullsrc=r=48000:cl=mono:d=12";

/**
 * The screen recording's sound: tone then room noise; none at all; or digital silence.
 */
export type ScreenSound = "voice" | "none" | "digital_silence";

const SCREEN_SOUND: Readonly<Record<ScreenSound, readonly string[]>> = {
  voice: ["-f", "lavfi", "-i", SCREEN_AUDIO, "-c:a", "libopus"],
  none: [],
  digital_silence: ["-f", "lavfi", "-i", DIGITAL_SILENCE, "-c:a", "libopus"],
};

function makeTrack(path: string, track: RecordingTrack, sound: ScreenSound): void {
  const audio = track === "screen" ? SCREEN_SOUND[sound] : [];
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=s=320x240:r=10:d=12", ...audio, "-c:v", "libvpx", "-b:v", "100k", "-shortest", path]);
}

/** Generates both tracks in `workDir` and stores them as chunks of take 1. */
export async function storeRecordedTake(recordings: RecordingStore, workDir: string, token: string = TAKE_TOKEN, sound: ScreenSound = "voice"): Promise<void> {
  for (const track of ["screen", "camera"] as const) {
    const path = join(workDir, `${track}.webm`);
    makeTrack(path, track, sound);
    const bytes = await readFile(path);
    for (let seq = 0; seq * CHUNK_BYTES < bytes.length; seq += 1) {
      await recordings.putChunk(token, { take: 1, track, seq }, bytes.subarray(seq * CHUNK_BYTES, (seq + 1) * CHUNK_BYTES));
    }
  }
}
