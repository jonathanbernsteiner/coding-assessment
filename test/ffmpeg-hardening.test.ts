/**
 * ffmpeg on candidate recordings: the input format is never guessed from the bytes, inputs
 * read local files only, a recording that is no WebM is refused by ffprobe before ffmpeg touches
 * it, and a local ffmpeg never inherits the app's secrets.
 */
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cutAudio,
  cutCameraClip,
  cutScreenClip,
  durationSeconds,
  hasAudioStream,
  joinClips,
  type MediaToolName,
  MediaToolError,
  type RemoteMediaTools,
  remuxWebm,
  runTool,
  speechBandLevelsDb,
} from "../lib/transcription/ffmpeg.ts";
import { hasFfmpeg } from "./recorded-take.ts";

interface Call {
  readonly tool: MediaToolName;
  readonly args: readonly string[];
}

const WEBM_PROBE = JSON.stringify({ format: { format_name: "matroska,webm" }, streams: [{ codec_type: "video", codec_name: "vp9" }, { codec_type: "audio", codec_name: "opus" }] });

/** Records every call; ffprobe answers `probe`, ffmpeg prints one loudness line. */
function fakeTools(probe: string = WEBM_PROBE): { readonly tools: RemoteMediaTools; readonly calls: Call[] } {
  const calls: Call[] = [];
  const tools: RemoteMediaTools = {
    async run(tool, args) {
      calls.push({ tool, args });
      if (tool === "ffprobe") return { stdout: args.includes("format=duration") ? "1.5\n" : args.includes("stream=index") ? "1\n" : probe, stderr: "" };
      return { stdout: "lavfi.astats.1.RMS_level=-30.0\n", stderr: "" };
    },
  };
  return { tools, calls };
}

/** Every input of the call comes after the protocol whitelist and a forced demuxer (the format check: a demuxer whitelist). */
function expectGuardedInputs(call: Call): void {
  const inputs = call.args.flatMap((arg, index) => (arg === "-i" ? [index] : []));
  expect(inputs.length).toBeGreaterThan(0);
  for (const at of inputs) {
    const before = call.args.slice(0, at);
    expect(before).toContain("-protocol_whitelist");
    expect(before[before.lastIndexOf("-protocol_whitelist") + 1]).toBe("file,pipe");
    if (call.args.includes("-format_whitelist")) expect(before[before.indexOf("-format_whitelist") + 1]).toBe("matroska,webm");
    else expect(before.at(-2)).toBe("-f");
  }
}

describe("ffmpeg and ffprobe argument lists", () => {
  it("force the demuxer and allow only local files on every input", async () => {
    const { tools, calls } = fakeTools();
    const clip = { input: "/w/take-1-screen.webm", startMs: 500, endMs: 3_500, output: "/w/q1-screen.mp4" };
    await remuxWebm(tools, "/w/take-1-screen-raw.webm", "/w/take-1-screen.webm");
    await cutScreenClip(tools, clip);
    await cutCameraClip(tools, { ...clip, output: "/w/q1-camera.mp4" });
    await cutAudio(tools, { ...clip, output: "/w/q1-audio.mp3" });
    await joinClips(tools, "/w/q1-screen.mp4.txt", "/w/q1-screen.mp4");
    await hasAudioStream(tools, "/w/take-1-screen.webm");
    await durationSeconds(tools, "/w/q1-screen.mp4");
    await speechBandLevelsDb(tools, "/w/q1-audio.mp3");
    calls.forEach(expectGuardedInputs);
    const demuxerOf = (call: Call) => call.args[call.args.indexOf("-i") - 1];
    expect(calls.filter((call) => call.tool === "ffmpeg").map(demuxerOf)).toEqual(["webm", "webm", "webm", "webm", "concat", "mp3"]);
    expect(calls.find((call) => call.args.includes("concat"))?.args).toEqual(expect.arrayContaining(["-safe", "0"]));
  });

  it("refuses an input whose kind it does not know, before running anything", async () => {
    const { tools, calls } = fakeTools();
    await expect(durationSeconds(tools, "/w/playlist.m3u8")).rejects.toBeInstanceOf(MediaToolError);
    expect(calls).toEqual([]);
  });
});

describe("the format check before a recording is processed", () => {
  it("probes the raw recording first, with only matroska allowed and only local files", async () => {
    const { tools, calls } = fakeTools();
    await remuxWebm(tools, "/w/raw.webm", "/w/take.webm");
    expect(calls.map((call) => call.tool)).toEqual(["ffprobe", "ffmpeg"]);
    const probe = calls[0]?.args ?? [];
    expect(probe).toEqual(expect.arrayContaining(["-protocol_whitelist", "file,pipe", "-format_whitelist", "matroska,webm"]));
  });

  it.each([
    ["an HLS playlist", JSON.stringify({ format: { format_name: "hls" }, streams: [{ codec_type: "video", codec_name: "h264" }] })],
    ["a WebM holding H.264", JSON.stringify({ format: { format_name: "matroska,webm" }, streams: [{ codec_type: "video", codec_name: "h264" }] })],
    ["a WebM with a subtitle track", JSON.stringify({ format: { format_name: "matroska,webm" }, streams: [{ codec_type: "video", codec_name: "vp8" }, { codec_type: "subtitle", codec_name: "webvtt" }] })],
    ["no streams at all", JSON.stringify({ format: { format_name: "matroska,webm" }, streams: [] })],
    ["unreadable output", "not json"],
  ])("refuses %s and never runs ffmpeg on it", async (_label, probe) => {
    const { tools, calls } = fakeTools(probe);
    await expect(remuxWebm(tools, "/w/raw.webm", "/w/take.webm")).rejects.toThrow(/not a WebM recording/);
    expect(calls.map((call) => call.tool)).toEqual(["ffprobe"]);
  });
});

describe.skipIf(!hasFfmpeg())("with the real ffmpeg", () => {
  let dir = "";
  afterEach(async () => {
    vi.unstubAllEnvs();
    if (dir !== "") await rm(dir, { recursive: true, force: true });
  });

  it("refuses an HLS playlist uploaded as a recording that points at a local file", async () => {
    dir = await mkdtemp(join(tmpdir(), "ffmpeg-hardening-"));
    const secret = join(dir, "secret.txt");
    await writeFile(secret, "SERVICE_ROLE_KEY=do-not-leak\n");
    const raw = join(dir, "take-1-screen-raw.webm");
    await writeFile(raw, `#EXTM3U\n#EXT-X-TARGETDURATION:10\n#EXTINF:10.0,\nfile://${secret}\n#EXT-X-ENDLIST\n`);
    const output = join(dir, "take-1-screen.webm");
    const tools = { ffmpegPath: "ffmpeg", ffprobePath: "ffprobe" };
    await expect(remuxWebm(tools, raw, output)).rejects.toThrow(/not a WebM recording/);
    expect(existsSync(output)).toBe(false);
  });

  it("runs a local ffmpeg without the app's environment", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-secret");
    const { stdout } = await runTool({ ffmpegPath: "/usr/bin/env", ffprobePath: "/usr/bin/env" }, "ffmpeg", []);
    expect(stdout).not.toContain("service-role-secret");
    expect(stdout).toContain("PATH=");
  });
});
