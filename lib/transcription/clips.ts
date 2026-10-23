/**
 * Cuts every answer of a walkthrough out of its take by the stored offsets: the screen with the
 * microphone and the camera as MP4 clips for the review page, the microphone as MP3 for the
 * transcriber. Silent answers are marked here, so they never go to the transcriber.
 */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { logError } from "../log.ts";
import { clipName, type MediaStore } from "../storage/media-store.ts";
import type { RecordingStore } from "../storage/recording-store.ts";
import type { Walkthrough } from "../walkthrough/schema.ts";
import { type AnswerSlot, type AnswerWindow, answerSlots, takesWithAnswers } from "./answer-windows.ts";
import { cutAudio, cutCameraClip, cutScreenClip, durationSeconds, hasAudioStream, maxVolumeDb, type MediaTools, MediaToolError } from "./ffmpeg.ts";
import { type PreparedTake, prepareTake } from "./take-files.ts";
import { NO_CLIPS, type QuestionTranscript } from "./types.ts";

/** Peaks below this are a muted or unplugged microphone, not speech. */
export const SILENCE_MAX_VOLUME_DB = -45;
/** Shorter answers hold nothing worth sending to the transcriber. */
const MIN_ANSWER_SECONDS = 1;
const WORK_DIR_PREFIX = "walkthrough-clips-";
export const RECORDING_DELETED = "the recording was deleted after the retention period";
export const RECORDING_MISSING = "no screen recording was stored for this take";

/** The seam the transcription service uses; tests pass a fake. */
export interface ClipCutter {
  cut(token: string, walkthrough: Walkthrough | null): Promise<readonly QuestionTranscript[]>;
}

export interface ClipCutterDeps {
  readonly recordings: RecordingStore;
  readonly media: MediaStore;
  readonly tools: MediaTools;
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

async function isSilent(tools: MediaTools, audioPath: string, length: number): Promise<boolean> {
  return length < MIN_ANSWER_SECONDS || (await maxVolumeDb(tools, audioPath)) < SILENCE_MAX_VOLUME_DB;
}

async function cutAnswer(deps: ClipCutterDeps, token: string, take: PreparedTake & { readonly screen: string }, window: AnswerWindow, workDir: string): Promise<QuestionTranscript> {
  const at = (name: string) => ({ input: take.screen, startMs: window.startMs, endMs: window.endMs, output: join(workDir, name) });
  const screenClip = at(clipName(window.question, "screen"));
  await cutScreenClip(deps.tools, screenClip);
  const cameraClip = take.camera === null ? null : { ...at(clipName(window.question, "camera")), input: take.camera };
  if (cameraClip !== null) await cutCameraClip(deps.tools, cameraClip);
  const length = await durationSeconds(deps.tools, screenClip.output);
  const audioClip = (await hasAudioStream(deps.tools, take.screen)) ? at(clipName(window.question, "audio")) : null;
  if (audioClip !== null) await cutAudio(deps.tools, audioClip);
  const silent = audioClip === null || (await isSilent(deps.tools, audioClip.output, length));
  const store = (clip: { readonly output: string } | null, name: string) => (clip === null ? null : deps.media.putFile(token, name, clip.output));
  const [screen, camera, audio] = await Promise.all([
    store(screenClip, clipName(window.question, "screen")),
    store(cameraClip, clipName(window.question, "camera")),
    store(silent ? null : audioClip, clipName(window.question, "audio")),
  ]);
  const status = silent ? "silent" : "pending";
  return { ...fromWindow(window), status, durationSeconds: length, clips: { screen, camera, audio }, text: "", segments: [], error: null };
}

/** Media problems end up on the page as a failed answer; anything else stops the run. */
async function clipsFor(deps: ClipCutterDeps, token: string, slot: AnswerSlot, takes: ReadonlyMap<number, TakeState>, workDir: string): Promise<QuestionTranscript> {
  if (slot.kind === "not_answered") return notAnswered(slot.question);
  const take = takes.get(slot.window.take);
  if (take === undefined) return failed(slot.window, RECORDING_MISSING);
  if ("error" in take) return failed(slot.window, take.error);
  const { screen } = take;
  if (screen === null) return failed(slot.window, RECORDING_MISSING);
  try {
    return await cutAnswer(deps, token, { ...take, screen }, slot.window, workDir);
  } catch (error: unknown) {
    if (!(error instanceof MediaToolError)) throw error;
    logError(`Cut the clips of question ${slot.window.question}`, error);
    return failed(slot.window, error.message);
  }
}

async function takeState(deps: ClipCutterDeps, token: string, take: number, workDir: string): Promise<TakeState> {
  try {
    return await prepareTake(deps.recordings, deps.tools, token, take, workDir);
  } catch (error: unknown) {
    if (!(error instanceof MediaToolError)) throw error;
    logError(`Prepare the recording of take ${take}`, error);
    return { take, error: error.message };
  }
}

async function cutAll(deps: ClipCutterDeps, token: string, walkthrough: Walkthrough, workDir: string): Promise<readonly QuestionTranscript[]> {
  const slots = answerSlots(walkthrough);
  const takes = takesWithAnswers(slots);
  const states = walkthrough.recordingDeletedAt !== null
    ? takes.map((take): TakeState => ({ take, error: RECORDING_DELETED }))
    : await Promise.all(takes.map((take) => takeState(deps, token, take, workDir)));
  const byTake = new Map(states.map((state) => [state.take, state]));
  // One answer after the other: each cut already keeps the CPU busy with video encoding.
  return slots.reduce<Promise<readonly QuestionTranscript[]>>(
    async (done, slot) => [...(await done), await clipsFor(deps, token, slot, byTake, workDir)],
    Promise.resolve([]),
  );
}

export function createClipCutter(deps: ClipCutterDeps): ClipCutter {
  return {
    async cut(token, walkthrough) {
      if (walkthrough === null) return [];
      const workDir = await mkdtemp(join(tmpdir(), WORK_DIR_PREFIX));
      try {
        return await cutAll(deps, token, walkthrough, workDir);
      } finally {
        await rm(workDir, { recursive: true, force: true });
      }
    },
  };
}
