/**
 * The ffmpeg and ffprobe calls behind the answer clips: make a recorded take seekable, cut one
 * answer out of it as an MP4 every browser plays and seeks well, cut its audio for the
 * transcriber, measure its loudness over time and its length. Nothing here goes through a shell.
 * The recordings are the candidate's bytes: ffprobe checks a take is WebM before anything else
 * reads it, every input names its demuxer (never guessed from the bytes) and reads local files
 * only, and a local ffmpeg runs without the app's environment.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { z } from "zod";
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

/** Inputs read local files and pipes only: a crafted file (an HLS playlist, a concat list) never reaches a URL. */
const ONLY_LOCAL_FILES = ["-protocol_whitelist", "file,pipe"] as const;
/** The demuxer of every file this module hands ffmpeg, by its extension: the format is never guessed from the bytes. */
const DEMUXERS: ReadonlyMap<string, string> = new Map([
  ["webm", "webm"],
  ["mp4", "mp4"],
  ["mp3", "mp3"],
  ["txt", "concat"],
]);
/** What a browser recording may be (lib/media/formats.ts): WebM with VP8, VP9 or AV1 video and Opus or Vorbis sound. */
const RECORDING_FORMAT = "matroska,webm";
const RECORDING_CODECS: ReadonlySet<string> = new Set(["vp8", "vp9", "av1", "opus", "vorbis"]);
const RECORDING_STREAM_TYPES: ReadonlySet<string> = new Set(["video", "audio"]);
const FOUND_CHARS = 40;
const probeSchema = z.object({
  format: z.object({ format_name: z.string() }),
  streams: z.array(z.object({ codec_type: z.string().optional(), codec_name: z.string().optional() })),
});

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

/** A local ffmpeg gets PATH and nothing else of the app's environment: no key ever sits in its /proc/self/environ. */
const toolEnv = (): NodeJS.ProcessEnv => ({ NODE_ENV: process.env.NODE_ENV, PATH: process.env.PATH ?? "" });

async function runLocal(path: string, args: readonly string[]): Promise<ToolOutput> {
  try {
    return await run(path, [...args], { timeout: TOOL_TIMEOUT_MS, maxBuffer: MAX_OUTPUT_BYTES, env: toolEnv() });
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

/** Runs ffmpeg or ffprobe with these arguments, here or on the media sandbox. */
export function runTool(tools: MediaTools, tool: MediaToolName, args: readonly string[]): Promise<ToolOutput> {
  if ("run" in tools) return tools.run(tool, args);
  return runLocal(tool === "ffmpeg" ? tools.ffmpegPath : tools.ffprobePath, args);
}

const seconds = (ms: number) => (ms / MS_PER_SECOND).toFixed(3);

/** One input: local files only, its demuxer named by its extension. Throws for a kind of file this module never makes. */
export function inputArgs(path: string): readonly string[] {
  const demuxer = DEMUXERS.get(path.split(".").at(-1) ?? "");
  if (demuxer === undefined) throw new MediaToolError(`Refusing ${path}: not a kind of file the clip cutter makes`);
  return [...ONLY_LOCAL_FILES, "-f", demuxer, "-i", path];
}

/** Seek, then read until the end offset (or the end of the take when it is null). */
function windowArgs(input: string, startMs: number, endMs: number | null): readonly string[] {
  const length = endMs === null ? [] : ["-t", seconds(Math.max(0, endMs - startMs))];
  return ["-ss", seconds(startMs), ...inputArgs(input), ...length];
}

function parseProbe(stdout: string): z.infer<typeof probeSchema> | null {
  try {
    const parsed = probeSchema.safeParse(JSON.parse(stdout));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

const isRecordingStream = ({ codec_type: type, codec_name: codec }: { codec_type?: string; codec_name?: string }) =>
  type !== undefined && codec !== undefined && RECORDING_STREAM_TYPES.has(type) && RECORDING_CODECS.has(codec);

/**
 * Refuses a recording that is not what a browser records (WebM with VP8, VP9 or AV1 and Opus or
 * Vorbis), before ffmpeg decodes it. ffprobe may only pick the matroska demuxer and read local files.
 */
export async function checkRecording(tools: MediaTools, file: string): Promise<void> {
  const probe = ["-v", "error", ...ONLY_LOCAL_FILES, "-format_whitelist", RECORDING_FORMAT, "-show_entries", "format=format_name:stream=codec_type,codec_name", "-of", "json", "-i", file];
  const { stdout } = await runTool(tools, "ffprobe", probe).catch((error: unknown) => {
    throw new MediaToolError(`${file} is not a WebM recording (ffprobe could not read it)`, { cause: error });
  });
  const found = parseProbe(stdout);
  const isWebm = found !== null && found.format.format_name === RECORDING_FORMAT && found.streams.length > 0 && found.streams.every(isRecordingStream);
  if (isWebm) return;
  const what = found === null ? "unreadable" : [found.format.format_name, ...found.streams.map((stream) => stream.codec_name ?? "?")].join(" ");
  throw new MediaToolError(`${file} is not a WebM recording (found ${what.replace(/[^\w ,.?-]/gu, "").slice(0, FOUND_CHARS)})`);
}

/** Browser recordings have no index: checked to be WebM, then copied stream by stream into a new WebM, which makes them seekable. */
export async function remuxWebm(tools: MediaTools, input: string, output: string): Promise<void> {
  await checkRecording(tools, input);
  await runTool(tools, "ffmpeg", ["-v", "error", "-y", ...inputArgs(input), "-c", "copy", output]);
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
  await runTool(tools, "ffmpeg", ["-v", "error", "-y", "-safe", "0", ...inputArgs(listFile), "-c", "copy", ...faststart, output]);
}

export async function hasAudioStream(tools: MediaTools, file: string): Promise<boolean> {
  const { stdout } = await runTool(tools, "ffprobe", ["-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", ...inputArgs(file)]);
  return stdout.trim() !== "";
}

/**
 * The speech band's loudness in dB (0 is full scale) per LEVEL_WINDOW_SECONDS window, in order;
 * -Infinity for digital silence. See speech.ts for what counts as a voice.
 */
export async function speechBandLevelsDb(tools: MediaTools, file: string): Promise<readonly number[]> {
  const { stdout } = await runTool(tools, "ffmpeg", ["-v", "error", "-nostats", ...inputArgs(file), "-af", LEVEL_FILTER, "-f", "null", "-"]);
  const levels = [...stdout.matchAll(RMS_LEVEL_LINE)].map((match) => decibels(match[1] ?? ""));
  if (levels.length === 0 || levels.some(Number.isNaN)) throw new MediaToolError(`Could not measure the loudness of ${file}`);
  return levels;
}

export async function durationSeconds(tools: MediaTools, file: string): Promise<number> {
  const { stdout } = await runTool(tools, "ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", ...inputArgs(file)]);
  const value = Number(stdout.trim());
  if (!Number.isFinite(value) || value < 0) throw new MediaToolError(`Could not read the length of ${file}`);
  return value;
}
