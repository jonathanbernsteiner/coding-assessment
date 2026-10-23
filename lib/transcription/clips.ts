/**
 * Cuts every answer of a walkthrough out of its take by the stored offsets: the screen with the
 * microphone and the camera as MP4 clips for the review page, the microphone as MP3 for the
 * transcriber. Silent answers are marked here, so they never go to the transcriber.
 * The ffmpeg work runs on a MediaHost: this machine, or a Vercel Sandbox when hosted.
 */
import { join } from "node:path";
import { logError } from "../log.ts";
import { clipName, type MediaRef, type MediaStore } from "../storage/media-store.ts";
import type { RecordingStore } from "../storage/recording-store.ts";
import type { Walkthrough } from "../walkthrough/schema.ts";
import { type AnswerSlot, type AnswerWindow, answerSlots, takesWithAnswers } from "./answer-windows.ts";
import { cutAudio, cutCameraClip, cutScreenClip, durationSeconds, hasAudioStream, type LocalMediaTools, maxVolumeDb, MediaToolError } from "./ffmpeg.ts";
import { createLocalHost, type MediaHost, type OpenedHost } from "./media-host.ts";
import { type PreparedTake, prepareTake } from "./take-files.ts";
import { NO_CLIPS, type QuestionTranscript } from "./types.ts";

/** Peaks below this are a muted or unplugged microphone, not speech. */
export const SILENCE_MAX_VOLUME_DB = -45;
/** Shorter answers hold nothing worth sending to the transcriber. */
const MIN_ANSWER_SECONDS = 1;
export const RECORDING_DELETED = "the recording was deleted after the retention period";
export const RECORDING_MISSING = "no screen recording was stored for this take";

/** The seam the transcription service uses; tests pass a fake. */
export interface ClipCutter {
  cut(token: string, walkthrough: Walkthrough | null): Promise<readonly QuestionTranscript[]>;
}

interface CutContext {
  readonly recordings: RecordingStore;
  readonly media: MediaStore;
  readonly host: MediaHost;
  readonly token: string;
  readonly workDir: string;
}

type TakeState = PreparedTake | { readonly take: number; readonly error: string };

function fromWindow(window: AnswerWindow) {
  return { question: window.question, take: window.take, startMs: window.startMs, endMs: window.endMs, endReason: window.endReason };
}

function failed(window: AnswerWindow, error: string): QuestionTranscript {
  return { ...fromWindow(window), status: "failed", durationSeconds: null, clips: NO_CLIPS, text: "", segments: [], error };
}

function notAnswered(question: number): QuestionTranscript {
  const nowhere = { take: null, startMs: null, endMs: null, endReason: null, durationSeconds: null };
  return { question, status: "not_answered", ...nowhere, clips: NO_CLIPS, text: "", segments: [], error: null };
}

async function isSilent(ctx: CutContext, audioPath: string, length: number): Promise<boolean> {
  return length < MIN_ANSWER_SECONDS || (await maxVolumeDb(ctx.host.tools, audioPath)) < SILENCE_MAX_VOLUME_DB;
}

function store(ctx: CutContext, clip: { readonly output: string } | null, name: string): Promise<MediaRef> | null {
  return clip === null ? null : ctx.host.withLocalCopy(clip.output, (localPath) => ctx.media.putFile(ctx.token, name, localPath));
}

async function cutAnswer(ctx: CutContext, take: PreparedTake & { readonly screen: string }, window: AnswerWindow): Promise<QuestionTranscript> {
  const { tools } = ctx.host;
  const at = (name: string) => ({ input: take.screen, startMs: window.startMs, endMs: window.endMs, output: join(ctx.workDir, name) });
  const screenClip = at(clipName(window.question, "screen"));
  await cutScreenClip(tools, screenClip);
  const cameraClip = take.camera === null ? null : { ...at(clipName(window.question, "camera")), input: take.camera };
  if (cameraClip !== null) await cutCameraClip(tools, cameraClip);
  const length = await durationSeconds(tools, screenClip.output);
  const audioClip = (await hasAudioStream(tools, take.screen)) ? at(clipName(window.question, "audio")) : null;
  if (audioClip !== null) await cutAudio(tools, audioClip);
  const silent = audioClip === null || (await isSilent(ctx, audioClip.output, length));
  const [screen, camera, audio] = await Promise.all([
    store(ctx, screenClip, clipName(window.question, "screen")),
    store(ctx, cameraClip, clipName(window.question, "camera")),
    store(ctx, silent ? null : audioClip, clipName(window.question, "audio")),
  ]);
  const status = silent ? "silent" : "pending";
  return { ...fromWindow(window), status, durationSeconds: length, clips: { screen, camera, audio }, text: "", segments: [], error: null };
}

/** Media problems end up on the page as a failed answer; anything else stops the run. */
async function clipsFor(ctx: CutContext, slot: AnswerSlot, takes: ReadonlyMap<number, TakeState>): Promise<QuestionTranscript> {
  if (slot.kind === "not_answered") return notAnswered(slot.question);
  const take = takes.get(slot.window.take);
  if (take === undefined) return failed(slot.window, RECORDING_MISSING);
  if ("error" in take) return failed(slot.window, take.error);
  const { screen } = take;
  if (screen === null) return failed(slot.window, RECORDING_MISSING);
  try {
    return await cutAnswer(ctx, { ...take, screen }, slot.window);
  } catch (error: unknown) {
    if (!(error instanceof MediaToolError)) throw error;
    logError(`Cut the clips of question ${slot.window.question}`, error);
    return failed(slot.window, error.message);
  }
}

async function takeState(ctx: CutContext, take: number): Promise<TakeState> {
  try {
    return await prepareTake(ctx.host, ctx.recordings, ctx.token, take, ctx.workDir);
  } catch (error: unknown) {
    if (!(error instanceof MediaToolError)) throw error;
    logError(`Prepare the recording of take ${take}`, error);
    return { take, error: error.message };
  }
}

async function cutAll(ctx: CutContext, walkthrough: Walkthrough): Promise<readonly QuestionTranscript[]> {
  const slots = answerSlots(walkthrough);
  const states = await Promise.all(takesWithAnswers(slots).map((take) => takeState(ctx, take)));
  const byTake = new Map(states.map((state) => [state.take, state]));
  // One answer after the other: each cut already keeps the CPU busy with video encoding.
  return slots.reduce<Promise<readonly QuestionTranscript[]>>(
    async (done, slot) => [...(await done), await clipsFor(ctx, slot, byTake)],
    Promise.resolve([]),
  );
}

/** True when there is a recording to cut from: some answer started, and retention has not deleted it. */
function needsRecording(walkthrough: Walkthrough): boolean {
  return walkthrough.recordingDeletedAt === null && takesWithAnswers(answerSlots(walkthrough)).length > 0;
}

/** The answers when no video can be cut: never answered, or failed because the recording is gone. */
function withoutRecording(walkthrough: Walkthrough): readonly QuestionTranscript[] {
  const reason = walkthrough.recordingDeletedAt === null ? RECORDING_MISSING : RECORDING_DELETED;
  return answerSlots(walkthrough).map((slot) => (slot.kind === "not_answered" ? notAnswered(slot.question) : failed(slot.window, reason)));
}

export interface HostedClipCutterDeps {
  readonly recordings: RecordingStore;
  readonly media: MediaStore;
  /** Opened only when there is video to cut, and closed again after the cut. */
  readonly openHost: () => Promise<OpenedHost>;
}

async function cutOn(deps: HostedClipCutterDeps, host: MediaHost, token: string, walkthrough: Walkthrough): Promise<readonly QuestionTranscript[]> {
  const workDir = await host.makeWorkDir();
  try {
    return await cutAll({ recordings: deps.recordings, media: deps.media, host, token, workDir }, walkthrough);
  } finally {
    await host.removeWorkDir(workDir);
  }
}

export function createHostedClipCutter(deps: HostedClipCutterDeps): ClipCutter {
  return {
    async cut(token, walkthrough) {
      if (walkthrough === null) return [];
      if (!needsRecording(walkthrough)) return withoutRecording(walkthrough);
      const opened = await deps.openHost();
      try {
        return await cutOn(deps, opened.host, token, walkthrough);
      } finally {
        await opened.close();
      }
    },
  };
}

export interface ClipCutterDeps {
  readonly recordings: RecordingStore;
  readonly media: MediaStore;
  readonly tools: LocalMediaTools;
}

/** Cuts on this machine with the given ffmpeg and ffprobe. */
export function createClipCutter(deps: ClipCutterDeps): ClipCutter {
  const host = createLocalHost(deps.tools);
  return createHostedClipCutter({ ...deps, openHost: async () => ({ host, close: async () => {} }) });
}
