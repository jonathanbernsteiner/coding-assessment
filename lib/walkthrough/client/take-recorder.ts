/**
 * Browser only: one take of the walkthrough as two MediaRecorders started together, the screen
 * with the microphone, and the camera on its own. Two plain recorders keep running when the tab
 * is in the background (a canvas picture in picture would freeze there); offsets apply to both.
 */
import {
  AUDIO_BITS_PER_SECOND,
  CAMERA_MIME_TYPES,
  CAMERA_VIDEO_BITS_PER_SECOND,
  CHUNK_INTERVAL_MS,
  pickMimeType,
  SCREEN_MIME_TYPES,
  SCREEN_VIDEO_BITS_PER_SECOND,
} from "../../media/formats.ts";
import type { RecordingTrack, Take } from "../schema.ts";

export interface TakeStreams {
  readonly screen: MediaStream;
  /** Camera video plus microphone audio, as the record page opened them. */
  readonly camera: MediaStream;
}

export interface RecordedChunk {
  readonly track: RecordingTrack;
  readonly seq: number;
  readonly blob: Blob;
}

export interface TakeRecorder {
  /** performance.now() when both recorders started: offset zero of this take. */
  readonly startedAtMs: number;
  /** Resolves once both recorders handed over their last chunk. */
  stop(): Promise<void>;
}

export type MimeTypes = Take["mimeTypes"];

/** Null when the browser cannot record video at all. */
export function supportedMimeTypes(): MimeTypes | null {
  if (typeof MediaRecorder === "undefined") return null;
  const isSupported = (mimeType: string) => MediaRecorder.isTypeSupported(mimeType);
  const screen = pickMimeType(SCREEN_MIME_TYPES, isSupported);
  const camera = pickMimeType(CAMERA_MIME_TYPES, isSupported);
  return screen === null || camera === null ? null : { screen, camera };
}

function startRecorder(
  track: RecordingTrack,
  stream: MediaStream,
  options: MediaRecorderOptions,
  onChunk: (chunk: RecordedChunk) => void,
  onError: () => void,
): () => Promise<void> {
  const recorder = new MediaRecorder(stream, options);
  let seq = 0;
  recorder.ondataavailable = (event) => {
    if (event.data.size === 0) return;
    onChunk({ track, seq, blob: event.data });
    seq += 1;
  };
  recorder.onerror = onError;
  const stopped = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });
  recorder.start(CHUNK_INTERVAL_MS);
  return () => {
    if (recorder.state !== "inactive") recorder.stop();
    return stopped;
  };
}

export function startTakeRecorder(
  streams: TakeStreams,
  mimeTypes: MimeTypes,
  onChunk: (chunk: RecordedChunk) => void,
  onError: () => void,
): TakeRecorder {
  const screenWithVoice = new MediaStream([...streams.screen.getVideoTracks(), ...streams.camera.getAudioTracks()]);
  const cameraOnly = new MediaStream(streams.camera.getVideoTracks());
  const stopScreen = startRecorder(
    "screen",
    screenWithVoice,
    { mimeType: mimeTypes.screen, videoBitsPerSecond: SCREEN_VIDEO_BITS_PER_SECOND, audioBitsPerSecond: AUDIO_BITS_PER_SECOND },
    onChunk,
    onError,
  );
  const stopCamera = startRecorder(
    "camera",
    cameraOnly,
    { mimeType: mimeTypes.camera, videoBitsPerSecond: CAMERA_VIDEO_BITS_PER_SECOND },
    onChunk,
    onError,
  );
  return {
    startedAtMs: performance.now(),
    stop: async () => {
      await Promise.all([stopScreen(), stopCamera()]);
    },
  };
}
