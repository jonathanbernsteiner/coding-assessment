/**
 * The ffmpeg and ffprobe calls behind the answer clips: make a recorded take seekable, cut one
 * answer out of it as an MP4 every browser plays and seeks well, cut its audio for the
 * transcriber, measure its loudness over time and its length. Nothing here goes through a shell.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { hasErrorCode } from "../storage/fs-errors.ts";

const run = promisify(execFile);
const TOOL_TIMEOUT_MS = 20 * 60_000;
const MAX_OUTPUT_BYTES = 16 * 1024 * 1024;
const MS_PER_SECOND = 1_000;
const STDERR_TAIL_CHARS = 300;

/*
 * Clips are re-encoded rather than copied: a copy can only start on a keyframe, which browser
 * recordings have seconds apart, so the clip and its transcript times would drift apart.
 * Screen recordings report a bogus frame rate: keep the real frame times (vfr) instead of
 * filling in frames. Even dimensions are required by H.264; text on screen stays sharp at crf 23.
 */
const MP4_ARGS = ["-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-fps_mode", "vfr", "-movflags", "+faststart"] as const;
const SCREEN_ARGS = [...MP4_ARGS, "-crf", "23", "-vf", "scale='min(1920,trunc(iw/2)*2)':-2", "-c:a", "aac", "-b:a", "96k", "-ac", "1"] as const;
const CAMERA_ARGS = [...MP4_ARGS, "-crf", "28", "-vf", "scale='min(640,trunc(iw/2)*2)':-2", "-an"] as const;
/** Mono 16 kHz MP3 at 32 kbit/s: what speech recognition needs, about 1 MB for 4 minutes. */
const AUDIO_ARGS = ["-vn", "-ac", "1", "-ar", "16000", "-c:a", "libmp3lame", "-b:a", "32k"] as const;

/** One loudness reading per window, as ametadata prints it: `lavfi.astats.1.RMS_level=-48.2`. */
const RMS_LEVEL_LINE = /^lavfi\.astats\.1\.RMS_level=(\S+)$/gm;
const LEVEL_SAMPLE_RATE = 16_000;
/** Loudness is read in windows this long: a syllable spans a few, a click only one. */
export const LEVEL_WINDOW_SECONDS = 0.05;
/** Where a voice carries its energy: below is mains hum and rumble, above is hiss and clicks. */
const SPEECH_BAND = "highpass=f=150,lowpass=f=4000";

/** Mono at 16 kHz, the speech band only, then one RMS reading per window printed to stdout. */
const LEVEL_FILTER = [
  `aformat=sample_rates=${LEVEL_SAMPLE_RATE}:channel_layouts=mono`,
  SPEECH_BAND,
  `asetnsamples=n=${Math.round(LEVEL_SAMPLE_RATE * LEVEL_WINDOW_SECONDS)}:p=0`,
  "astats=metadata=1:reset=1:measure_perchannel=RMS_level:measure_overall=none",
  "ametadata=print:key=lavfi.astats.1.RMS_level:file=-",
].join(",");

const decibels = (value: string) => (value === "-inf" ? Number.NEGATIVE_INFINITY : Number(value));

export type MediaToolName = "ffmpeg" | "ffprobe";

export interface ToolOutput {
  readonly stdout: string;
  readonly stderr: string;
}

/** ffmpeg and ffprobe on this machine, by path. */
export interface LocalMediaTools {
  readonly ffmpegPath: string;
  readonly ffprobePath: string;
}

/** ffmpeg and ffprobe somewhere else (a Vercel Sandbox). `run` throws MediaToolError on failure. */
export interface RemoteMediaTools {
  run(tool: MediaToolName, args: readonly string[]): Promise<ToolOutput>;
}

export type MediaTools = LocalMediaTools | RemoteMediaTools;

/** A media step failed. The message is safe to show reviewers. */
export class MediaToolError extends Error {
  name = "MediaToolError";
}

function stderrTail(error: unknown): string {
  return error instanceof Error && "stderr" in error ? String(error.stderr) : "";
}

async function runLocal(path: string, args: readonly string[]): Promise<ToolOutput> {
  try {
    return await run(path, [...args], { timeout: TOOL_TIMEOUT_MS, maxBuffer: MAX_OUTPUT_BYTES });
  } catch (error: unknown) {
    if (hasErrorCode(error, "ENOENT")) {
      throw new MediaToolError(`${path} is not installed. Install ffmpeg or set FFMPEG_PATH and FFPROBE_PATH.`, { cause: error });
    }
    throw toolFailure(path, stderrTail(error), error);
  }
}

/** A failed tool's message: what ran and the end of its error output. Safe to show reviewers. */
export function toolFailure(tool: string, stderr: string, cause?: unknown): MediaToolError {
  return new MediaToolError(`${tool} failed: ${stderr.trim().slice(-STDERR_TAIL_CHARS) || "no output"}`, { cause });
}

function runTool(tools: MediaTools, tool: MediaToolName, args: readonly string[]): Promise<ToolOutput> {
  if ("run" in tools) return tools.run(tool, args);
  return runLocal(tool === "ffmpeg" ? tools.ffmpegPath : tools.ffprobePath, args);
}

const seconds = (ms: number) => (ms / MS_PER_SECOND).toFixed(3);

/** Seek, then read until the end offset (or the end of the take when it is null). */
function windowArgs(input: string, startMs: number, endMs: number | null): readonly string[] {
  const length = endMs === null ? [] : ["-t", seconds(Math.max(0, endMs - startMs))];
  return ["-ss", seconds(startMs), "-i", input, ...length];
}

/** Browser recordings have no index: copying the streams into a new WebM makes them seekable. */
export async function remuxWebm(tools: MediaTools, input: string, output: string): Promise<void> {
  await runTool(tools, "ffmpeg", ["-v", "error", "-y", "-i", input, "-c", "copy", output]);
}

export interface ClipWindow {
  readonly input: string;
  readonly startMs: number;
  readonly endMs: number | null;
  readonly output: string;
}

const cut = (tools: MediaTools, clip: ClipWindow, args: readonly string[]) =>
  runTool(tools, "ffmpeg", ["-v", "error", "-y", ...windowArgs(clip.input, clip.startMs, clip.endMs), ...args, clip.output]);

/** The screen with the microphone, as MP4. */
export async function cutScreenClip(tools: MediaTools, clip: ClipWindow): Promise<void> {
  await cut(tools, clip, SCREEN_ARGS);
}

/** The camera, silent and small, as MP4. */
export async function cutCameraClip(tools: MediaTools, clip: ClipWindow): Promise<void> {
  await cut(tools, clip, CAMERA_ARGS);
}

/** The microphone alone, as MP3 for the transcriber. */
export async function cutAudio(tools: MediaTools, clip: ClipWindow): Promise<void> {
  await cut(tools, clip, AUDIO_ARGS);
}

/** The list file of ffmpeg's concat demuxer: one quoted path per line. */
export function concatList(paths: readonly string[]): string {
  return paths.map((path) => `file '${path.replaceAll("'", "'\\''")}'\n`).join("");
}

/**
 * Joins clips cut with the same settings, in the order of `listFile` (see concatList), without
 * encoding them again: one answer given in several parts after the candidate went back to it.
 */
export async function joinClips(tools: MediaTools, listFile: string, output: string): Promise<void> {
  const faststart = output.endsWith(".mp4") ? ["-movflags", "+faststart"] : [];
  await runTool(tools, "ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", listFile, "-c", "copy", ...faststart, output]);
}

export async function hasAudioStream(tools: MediaTools, file: string): Promise<boolean> {
  const { stdout } = await runTool(tools, "ffprobe", ["-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", file]);
  return stdout.trim() !== "";
}

/**
 * The speech band's loudness in dB (0 is full scale) per LEVEL_WINDOW_SECONDS window, in order;
 * -Infinity for digital silence. See speech.ts for what counts as a voice.
 */
export async function speechBandLevelsDb(tools: MediaTools, file: string): Promise<readonly number[]> {
  const { stdout } = await runTool(tools, "ffmpeg", ["-v", "error", "-nostats", "-i", file, "-af", LEVEL_FILTER, "-f", "null", "-"]);
  const levels = [...stdout.matchAll(RMS_LEVEL_LINE)].map((match) => decibels(match[1] ?? ""));
  if (levels.length === 0 || levels.some(Number.isNaN)) throw new MediaToolError(`Could not measure the loudness of ${file}`);
  return levels;
}

export async function durationSeconds(tools: MediaTools, file: string): Promise<number> {
  const { stdout } = await runTool(tools, "ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]);
  const value = Number(stdout.trim());
  if (!Number.isFinite(value) || value < 0) throw new MediaToolError(`Could not read the length of ${file}`);
  return value;
}
