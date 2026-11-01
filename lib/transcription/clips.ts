/**
 * Cuts every answer of a walkthrough out of its take by the stored offsets: the screen with the
 * microphone and the camera as MP4 clips for the review page, the microphone as MP3 for the
 * transcriber. Answers without speech (silence or room noise, see speech.ts) are marked silent
 * here, so they never go to the transcriber; answers whose recording holds no microphone at all
 * (no sound track, or digital silence) are marked no_microphone, so reviewers are told so.
 * The ffmpeg work runs on a MediaHost: this machine, or a Vercel Sandbox when hosted.
 */
import { logError, logWarning, tokenHint } from "../log.ts";
import { clipName, type MediaRef, type MediaStore } from "../storage/media-store.ts";
import type { RecordingStore } from "../storage/recording-store.ts";
import type { Walkthrough } from "../walkthrough/schema.ts";
import { cutAnswerFiles, type PartSource } from "./answer-cut.ts";
import { type AnswerSlot, type AnswerWindow, answerSlots, takesWithAnswers, windowSpan } from "./answer-windows.ts";
import { durationSeconds, LEVEL_WINDOW_SECONDS, type LocalMediaTools, MediaToolError, speechBandLevelsDb } from "./ffmpeg.ts";
import { createLocalHost, type MediaHost, type OpenedHost } from "./media-host.ts";
import { hasMicrophoneSignal, hasSpeech } from "./speech.ts";
import { type PreparedTake, prepareTake } from "./take-files.ts";
import { NO_CLIPS, type QuestionTranscript } from "./types.ts";

/** Shorter answers hold nothing worth sending to the transcriber. */
const MIN_ANSWER_SECONDS = 1;
const RECORDING_DELETED = "the recording was deleted after the retention period";
export const RECORDING_MISSING = "no screen recording was stored for this take";

/** The seam the transcription service uses; tests pass a fake. */
export interface ClipCutter {
  /** One entry per question of the challenge (`questionCount`); none without a walkthrough. */
  cut(token: string, walkthrough: Walkthrough | null, questionCount: number): Promise<readonly QuestionTranscript[]>;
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
  return { question: window.question, ...windowSpan(window), endReason: window.endReason };
}

function failed(window: AnswerWindow, error: string): QuestionTranscript {
  return { ...fromWindow(window), status: "failed", durationSeconds: null, clips: NO_CLIPS, text: "", segments: [], error };
}

function notAnswered(question: number): QuestionTranscript {
  const nowhere = { take: null, startMs: null, endMs: null, endReason: null, durationSeconds: null };
  return { question, status: "not_answered", ...nowhere, clips: NO_CLIPS, text: "", segments: [], error: null };
}

type Hearing = "speech" | "silent" | "no_microphone";

/** What the answer's sound holds: no sound track or digital silence is no microphone; room noise alone is silent. */
async function hear(ctx: CutContext, audioPath: string | null, length: number): Promise<Hearing> {
  if (audioPath === null) return "no_microphone";
  if (length < MIN_ANSWER_SECONDS) return "silent";
  const levels = await speechBandLevelsDb(ctx.host.tools, audioPath);
  if (!hasMicrophoneSignal(levels)) return "no_microphone";
  return hasSpeech(levels, LEVEL_WINDOW_SECONDS) ? "speech" : "silent";
}

const STATUS_OF = { speech: "pending", silent: "silent", no_microphone: "no_microphone" } as const satisfies Record<Hearing, QuestionTranscript["status"]>;

function store(ctx: CutContext, path: string | null, name: string): Promise<MediaRef> | null {
  return path === null ? null : ctx.host.withLocalCopy(path, (localPath) => ctx.media.putFile(ctx.token, name, localPath));
}

async function cutAnswer(ctx: CutContext, window: AnswerWindow, sources: readonly PartSource[]): Promise<QuestionTranscript> {
  const files = await cutAnswerFiles(ctx.host, ctx.workDir, window.question, sources);
  const length = await durationSeconds(ctx.host.tools, files.screen);
  const hearing = await hear(ctx, files.audio, length);
  if (hearing === "no_microphone") {
    logWarning(`Question ${window.question} of ${tokenHint(ctx.token)} holds no microphone`, files.audio === null ? "no sound track in the recording" : "only digital silence");
  }
  const [screen, camera, audio] = await Promise.all([
    store(ctx, files.screen, clipName(window.question, "screen")),
    store(ctx, files.camera, clipName(window.question, "camera")),
    store(ctx, hearing === "speech" ? files.audio : null, clipName(window.question, "audio")),
  ]);
  return { ...fromWindow(window), status: STATUS_OF[hearing], durationSeconds: length, clips: { screen, camera, audio }, text: "", segments: [], error: null };
}

/** Every part of the answer with its take's files, or why the answer cannot be cut. */
function partSources(window: AnswerWindow, takes: ReadonlyMap<number, TakeState>): readonly PartSource[] | { readonly error: string } {
  const sources = window.parts.map((part): PartSource | string => {
    const take = takes.get(part.take);
    if (take === undefined) return RECORDING_MISSING;
    if ("error" in take) return take.error;
    return take.screen === null ? RECORDING_MISSING : { ...part, screen: take.screen, camera: take.camera };
  });
  const error = sources.find((source) => typeof source === "string");
  return error === undefined ? sources.filter((source) => typeof source !== "string") : { error };
}

/** Media problems end up on the page as a failed answer; anything else stops the run. */
async function clipsFor(ctx: CutContext, slot: AnswerSlot, takes: ReadonlyMap<number, TakeState>): Promise<QuestionTranscript> {
  if (slot.kind === "not_answered") return notAnswered(slot.question);
  const sources = partSources(slot.window, takes);
  if ("error" in sources) return failed(slot.window, sources.error);
  try {
    return await cutAnswer(ctx, slot.window, sources);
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

async function cutAll(ctx: CutContext, slots: readonly AnswerSlot[]): Promise<readonly QuestionTranscript[]> {
  const states = await Promise.all(takesWithAnswers(slots).map((take) => takeState(ctx, take)));
  const byTake = new Map(states.map((state) => [state.take, state]));
  // One answer after the other: each cut already keeps the CPU busy with video encoding.
  return slots.reduce<Promise<readonly QuestionTranscript[]>>(
    async (done, slot) => [...(await done), await clipsFor(ctx, slot, byTake)],
    Promise.resolve([]),
  );
}

/** True when there is a recording to cut from: some answer started, and retention has not deleted it. */
function needsRecording(walkthrough: Walkthrough, slots: readonly AnswerSlot[]): boolean {
  return walkthrough.recordingDeletedAt === null && takesWithAnswers(slots).length > 0;
}

/** The answers when no video can be cut: never answered, or failed because the recording is gone. */
function withoutRecording(walkthrough: Walkthrough, slots: readonly AnswerSlot[]): readonly QuestionTranscript[] {
  const reason = walkthrough.recordingDeletedAt === null ? RECORDING_MISSING : RECORDING_DELETED;
  return slots.map((slot) => (slot.kind === "not_answered" ? notAnswered(slot.question) : failed(slot.window, reason)));
}

export interface HostedClipCutterDeps {
  readonly recordings: RecordingStore;
  readonly media: MediaStore;
  /** Opened only when there is video to cut, and closed again after the cut. */
  readonly openHost: () => Promise<OpenedHost>;
}

async function cutOn(deps: HostedClipCutterDeps, host: MediaHost, token: string, slots: readonly AnswerSlot[]): Promise<readonly QuestionTranscript[]> {
  const workDir = await host.makeWorkDir();
  try {
    return await cutAll({ recordings: deps.recordings, media: deps.media, host, token, workDir }, slots);
  } finally {
    await host.removeWorkDir(workDir);
  }
}

export function createHostedClipCutter(deps: HostedClipCutterDeps): ClipCutter {
  return {
    async cut(token, walkthrough, questionCount) {
      if (walkthrough === null) return [];
      const slots = answerSlots(walkthrough, questionCount);
      if (!needsRecording(walkthrough, slots)) return withoutRecording(walkthrough, slots);
      const opened = await deps.openHost();
      try {
        return await cutOn(deps, opened.host, token, slots);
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
