/**
 * Browser only: one take of the walkthrough as two MediaRecorders started together, the screen
 * with the microphone, and the camera on its own. Two plain recorders keep running when the tab
 * is in the background (a canvas picture in picture would freeze there); offsets apply to both.
 * A take never starts without a live microphone track: Chrome's MediaRecorder leaves an ended one
 * out of the file without a word.
 */
import { NoMicrophoneError } from "../../media/messages.ts";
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
  /** Camera video plus microphone audio; the audio track stays the same across a microphone switch (lib/media/mic-router.ts). */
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
  /**
   * Hands over what both recorders hold right now as a chunk, instead of waiting for the next
   * interval: before Next, and when the page is hidden or goes away (a reload must not lose the
   * last seconds of an answer).
   */
  flush(): void;
  /** Resolves once both recorders handed over their last chunk. */
  stop(): Promise<void>;
}

interface RunningRecorder {
  readonly flush: () => void;
  readonly stop: () => Promise<void>;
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
): RunningRecorder {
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
  return {
    flush: () => {
      if (recorder.state === "recording") recorder.requestData();
    },
    stop: () => {
      if (recorder.state !== "inactive") recorder.stop();
      return stopped;
    },
  };
}

/** The microphone tracks a take can record: there and live, never an ended one. */
export function liveAudioTracks(stream: MediaStream): readonly MediaStreamTrack[] {
  return stream.getAudioTracks().filter((track) => track.readyState === "live");
}

/** Throws NoMicrophoneError, before any recorder starts, when the camera stream holds no live microphone track. */
export function startTakeRecorder(
  streams: TakeStreams,
  mimeTypes: MimeTypes,
  onChunk: (chunk: RecordedChunk) => void,
  onError: () => void,
): TakeRecorder {
  const voice = liveAudioTracks(streams.camera);
  if (voice.length === 0) throw new NoMicrophoneError("The take has no live microphone track");
  const screenWithVoice = new MediaStream([...streams.screen.getVideoTracks(), ...voice]);
  const cameraOnly = new MediaStream(streams.camera.getVideoTracks());
  const screen = startRecorder(
    "screen",
    screenWithVoice,
    { mimeType: mimeTypes.screen, videoBitsPerSecond: SCREEN_VIDEO_BITS_PER_SECOND, audioBitsPerSecond: AUDIO_BITS_PER_SECOND },
    onChunk,
    onError,
  );
  const camera = startRecorder(
    "camera",
    cameraOnly,
    { mimeType: mimeTypes.camera, videoBitsPerSecond: CAMERA_VIDEO_BITS_PER_SECOND },
    onChunk,
    onError,
  );
  return {
    startedAtMs: performance.now(),
    flush: () => {
      screen.flush();
      camera.flush();
    },
    stop: async () => {
      await Promise.all([screen.stop(), camera.stop()]);
    },
  };
}
