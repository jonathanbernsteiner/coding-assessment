/**
 * Browser only: the microphone through Web Audio, so a recording keeps one audio track while the
 * candidate switches microphones mid answer. One AudioContext: the current microphone is a source
 * node feeding a destination node, whose track the recorder takes, and the level meter's analyser.
 * A switch opens the new microphone, connects it, then disconnects and stops the old one; the
 * recorder never sees a change. Plain TypeScript with an injectable context and opener, for tests.
 */
import { logWarning } from "../log.ts";

const FFT_SIZE = 1024;
/** Events browsers count as a user gesture, the only time a suspended AudioContext may resume. */
const GESTURES = ["pointerdown", "keydown", "click"] as const;

/** The parts of a Web Audio node this uses; the browser's nodes fit, tests pass their own. */
export interface AudioNodeLike {
  connect(destination: AudioNodeLike): unknown;
  disconnect(): void;
}

export interface AnalyserLike extends AudioNodeLike {
  fftSize: number;
  getFloatTimeDomainData(samples: Float32Array<ArrayBuffer>): void;
}

/** The parts of an AudioContext this uses. */
export interface AudioContextLike {
  readonly state: string;
  createMediaStreamSource(stream: MediaStream): AudioNodeLike;
  createMediaStreamDestination(): AudioNodeLike & { readonly stream: MediaStream };
  createAnalyser(): AnalyserLike;
  resume(): Promise<void>;
  close(): Promise<void>;
}

/** How a switch ended: switched to the microphone now recording, overtaken by a newer pick, or failed (the old one stays on). */
export type MicSwitch =
  | { readonly kind: "switched"; readonly micId: string }
  | { readonly kind: "superseded" }
  | { readonly kind: "failed"; readonly error: unknown };

export interface MicRouter {
  /** What the recorder records: the same track whichever microphone feeds it. */
  readonly track: MediaStreamTrack;
  /**
   * The microphone feeding in now; null before any did. Its track can end (unplugged) while
   * `track` stays live and records silence: the record page's microphone check reads this one.
   */
  readonly micTrack: MediaStreamTrack | null;
  /** False while the context is suspended or interrupted: `track` then carries no sound. */
  readonly isRunning: boolean;
  /** The level meter's tap; it follows every switch. */
  readonly analyser: AnalyserLike;
  /**
   * Opens the microphone and feeds it in; on failure the current one keeps feeding. Only the latest
   * pick applies. Null opens the browser's default microphone.
   */
  switchTo(deviceId: string | null): Promise<MicSwitch>;
  /** Resumes a suspended context; call it on every click or key press. */
  resume(): void;
  /** Stops every microphone track and closes the context. */
  close(): void;
}

export interface MicRouterOptions {
  readonly context: AudioContextLike;
  /** The microphone the page opened with, or null when none opened (switchTo feeds one in later). Only its audio tracks are ever stopped. */
  readonly mic: MediaStream | null;
  readonly openMic: (deviceId: string | null) => Promise<MediaStream>;
}

interface Feed {
  readonly mic: MediaStream;
  readonly source: AudioNodeLike;
}

function stopAudio(stream: MediaStream): void {
  stream.getAudioTracks().forEach((track) => track.stop());
}

function closeContext(context: AudioContextLike): void {
  context.close().catch((error: unknown) => logWarning("microphone audio could not close", error));
}

function micIdOf(stream: MediaStream, requested: string | null): string {
  return stream.getAudioTracks()[0]?.getSettings().deviceId || (requested ?? "");
}

class WebAudioMicRouter implements MicRouter {
  readonly track: MediaStreamTrack;
  readonly analyser: AnalyserLike;
  readonly #context: AudioContextLike;
  readonly #destination: AudioNodeLike & { readonly stream: MediaStream };
  readonly #openMic: (deviceId: string | null) => Promise<MediaStream>;
  #feed: Feed | null;
  #latest = 0;
  #isClosed = false;

  constructor({ context, mic, openMic }: MicRouterOptions) {
    this.#context = context;
    this.#openMic = openMic;
    this.#destination = context.createMediaStreamDestination();
    this.analyser = context.createAnalyser();
    this.analyser.fftSize = FFT_SIZE;
    const track = this.#destination.stream.getAudioTracks()[0];
    if (track === undefined) throw new Error("Web Audio gave no audio track");
    this.track = track;
    this.#feed = mic === null ? null : this.#connect(mic);
  }

  get micTrack(): MediaStreamTrack | null {
    return this.#feed?.mic.getAudioTracks()[0] ?? null;
  }

  get isRunning(): boolean {
    return !this.#isClosed && this.#context.state === "running";
  }

  async switchTo(deviceId: string | null): Promise<MicSwitch> {
    this.#latest += 1;
    const request = this.#latest;
    let next: MediaStream;
    try {
      next = await this.#openMic(deviceId);
    } catch (error: unknown) {
      return this.#isCurrent(request) ? { kind: "failed", error } : { kind: "superseded" };
    }
    if (!this.#isCurrent(request)) {
      stopAudio(next);
      return { kind: "superseded" };
    }
    return this.#swap(next, deviceId);
  }

  resume(): void {
    if (this.#isClosed || this.#context.state === "running") return;
    this.#context.resume().catch((error: unknown) => logWarning("microphone audio could not resume", error));
  }

  close(): void {
    if (this.#isClosed) return;
    this.#isClosed = true;
    this.#feed?.source.disconnect();
    if (this.#feed !== null) stopAudio(this.#feed.mic);
    this.track.stop();
    closeContext(this.#context);
  }

  #isCurrent(request: number): boolean {
    return !this.#isClosed && request === this.#latest;
  }

  /** The new source is connected before the old one lets go, so the track never has a gap. */
  #swap(next: MediaStream, deviceId: string | null): MicSwitch {
    const previous = this.#feed;
    try {
      this.#feed = this.#connect(next);
    } catch (error: unknown) {
      stopAudio(next);
      return { kind: "failed", error };
    }
    previous?.source.disconnect();
    if (previous !== null) stopAudio(previous.mic);
    return { kind: "switched", micId: micIdOf(next, deviceId) };
  }

  #connect(mic: MediaStream): Feed {
    const source = this.#context.createMediaStreamSource(mic);
    source.connect(this.#destination);
    source.connect(this.analyser);
    return { mic, source };
  }
}

export function createMicRouter(options: MicRouterOptions): MicRouter {
  return new WebAudioMicRouter(options);
}

/**
 * The router on the browser's own AudioContext (its default rate: Firefox refuses a microphone on
 * any other). Null where Web Audio can't carry the microphone: the raw track is recorded then.
 */
export function browserMicRouter(mic: MediaStream | null, openMic: (deviceId: string | null) => Promise<MediaStream>): MicRouter | null {
  if (typeof AudioContext === "undefined") return null;
  let context: AudioContext | null = null;
  try {
    context = new AudioContext();
    return createMicRouter({ context, mic, openMic });
  } catch (error: unknown) {
    logWarning("microphone routing unavailable, recording the microphone directly", error);
    if (context !== null) closeContext(context);
    return null;
  }
}

/** Calls `onGesture` on every click and key press anywhere on the page; returns the cleanup. */
export function watchGestures(target: EventTarget, onGesture: () => void): () => void {
  GESTURES.forEach((name) => target.addEventListener(name, onGesture, { capture: true }));
  return () => GESTURES.forEach((name) => target.removeEventListener(name, onGesture, { capture: true }));
}
