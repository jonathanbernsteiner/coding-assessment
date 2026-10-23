/**
 * The files of one answer on the host: screen with sound, camera, and audio for the transcriber.
 * An answer in one part is cut straight out of its take; one the candidate came back to with
 * Previous is cut part by part and the parts are joined, so reviewers still get one clip.
 */
import { join } from "node:path";
import { type ClipKind, clipName } from "../storage/media-store.ts";
import type { AnswerPart } from "./answer-windows.ts";
import { type ClipWindow, concatList, cutAudio, cutCameraClip, cutScreenClip, hasAudioStream, joinClips, type MediaTools } from "./ffmpeg.ts";
import type { MediaHost } from "./media-host.ts";

/** One part of an answer with the files of its take. */
export interface PartSource extends AnswerPart {
  readonly screen: string;
  readonly camera: string | null;
}

export interface AnswerFiles {
  readonly screen: string;
  readonly camera: string | null;
  /** Null when the screen recording has no sound track. */
  readonly audio: string | null;
}

type Input = Omit<ClipWindow, "output">;

const CUTTERS: Readonly<Record<ClipKind, (tools: MediaTools, clip: ClipWindow) => Promise<void>>> = {
  screen: cutScreenClip,
  camera: cutCameraClip,
  audio: cutAudio,
};

async function* once(text: string): AsyncGenerator<Buffer> {
  yield Buffer.from(text);
}

/** Cuts one kind of clip from every part, then joins the parts when there are several. */
async function cutKind(host: MediaHost, workDir: string, question: number, kind: ClipKind, inputs: readonly Input[]): Promise<string> {
  const name = clipName(question, kind);
  const output = join(workDir, name);
  const cut = CUTTERS[kind];
  const [only, ...more] = inputs;
  if (only !== undefined && more.length === 0) {
    await cut(host.tools, { ...only, output });
    return output;
  }
  const parts = inputs.map((input, index) => ({ ...input, output: join(workDir, `part${index + 1}-${name}`) }));
  // One part after the other: each cut already keeps the CPU busy with video encoding.
  for (const part of parts) await cut(host.tools, part);
  const listFile = join(workDir, `${name}.txt`);
  await host.writeJoined(listFile, once(concatList(parts.map((part) => part.output))));
  await joinClips(host.tools, listFile, output);
  return output;
}

const window = (input: string, part: AnswerPart): Input => ({ input, startMs: part.startMs, endMs: part.endMs });

/** Camera clips only when every part's take has a camera recording. */
function cameraInputs(sources: readonly PartSource[]): readonly Input[] | null {
  const inputs = sources.flatMap((source) => (source.camera === null ? [] : [window(source.camera, source)]));
  return inputs.length === sources.length ? inputs : null;
}

async function everyHasAudio(tools: MediaTools, sources: readonly PartSource[]): Promise<boolean> {
  const screens = [...new Set(sources.map((source) => source.screen))];
  return (await Promise.all(screens.map((screen) => hasAudioStream(tools, screen)))).every(Boolean);
}

/** Cuts the answer of `question` (1-based) from its parts, in recording order. */
export async function cutAnswerFiles(host: MediaHost, workDir: string, question: number, sources: readonly PartSource[]): Promise<AnswerFiles> {
  const screenInputs = sources.map((source) => window(source.screen, source));
  const screen = await cutKind(host, workDir, question, "screen", screenInputs);
  const cameras = cameraInputs(sources);
  const camera = cameras === null ? null : await cutKind(host, workDir, question, "camera", cameras);
  const audio = (await everyHasAudio(host.tools, sources)) ? await cutKind(host, workDir, question, "audio", screenInputs) : null;
  return { screen, camera, audio };
}
