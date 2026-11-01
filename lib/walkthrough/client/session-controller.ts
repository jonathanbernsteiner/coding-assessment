/**
 * Runs one walkthrough session in the browser: opens a take on the server, records it,
 * uploads chunks while recording, walks the questions and submits after the last one.
 * Plain TypeScript with injectable API and recorder, so tests can drive it without a browser.
 */
import { USER_MESSAGES } from "../../services/errors.ts";
import { MEDIA_MESSAGES, NoMicrophoneError } from "../../media/messages.ts";
import type { ChunkParams, WalkthroughEvent, WalkthroughProgress } from "../schema.ts";
import { advance, goBack, moveOn, type Run, type Step, startAnswering, startRun } from "../sequence.ts";
import { questionCountOf, type WalkthroughTiming } from "../timing.ts";
import { postWalkthroughEvent, uploadChunk } from "./api.ts";
import { createSendQueue, PermanentSendError, type QueueStatus } from "./send-queue.ts";
import { type MimeTypes, type RecordedChunk, startTakeRecorder, supportedMimeTypes, type TakeRecorder, type TakeStreams } from "./take-recorder.ts";

export type SessionStage = "idle" | "starting" | "recording" | "interrupted" | "finishing" | "failed";

export interface SessionCallbacks {
  readonly onStage: (stage: SessionStage) => void;
  readonly onRun: (run: Run | null, clockMs: number) => void;
  readonly onFailure: (message: string) => void;
  readonly onUploads: (status: QueueStatus) => void;
  readonly onSends: (status: QueueStatus) => void;
  readonly onSubmitted: () => void;
}

export interface SessionDeps {
  readonly postEvent: (token: string, event: WalkthroughEvent) => Promise<WalkthroughProgress>;
  readonly uploadChunk: (token: string, chunk: ChunkParams, blob: Blob) => Promise<void>;
  readonly startRecorder: (
    streams: TakeStreams,
    mimeTypes: MimeTypes,
    onChunk: (chunk: RecordedChunk) => void,
    onError: () => void,
  ) => TakeRecorder;
  readonly mimeTypes: () => MimeTypes | null;
  readonly newId: () => string;
  readonly now: () => number;
}

/** How a take starts: the first question's read time already used while the screen was not shared. */
export interface StartOptions {
  readonly readUsedMs: number;
}

export interface SessionController {
  /** Opens a take and starts recording at the first unanswered question. */
  start(streams: TakeStreams, options?: StartOptions): Promise<void>;
  /** Applies due read and answer timers. Call a few times a second while recording. */
  tick(): void;
  /** "Next ›", or "Finish recording" on the last question. Flushes the recorders first. */
  moveOn(): void;
  /** "Previous". */
  goBack(): void;
  /** "Start answering": skips the rest of the read time. */
  startAnswering(): void;
  /** Screen sharing stopped: end this take; the next start() opens a new one. */
  interrupt(): void;
  /** Every answer is in already (a reload after the last one): just submit. */
  finishWithoutRecording(): Promise<void>;
  retryNow(): void;
  /** Hands over what the recorders hold now as chunks (the page is hidden or about to unload). */
  flush(): void;
  /** Stops recording when the page goes away. The session can still start again. */
  dispose(): void;
}

export interface ControllerOptions {
  readonly token: string;
  readonly timing: WalkthroughTiming;
  readonly callbacks: SessionCallbacks;
  readonly deps?: Partial<SessionDeps>;
}

interface ChunkUpload extends ChunkParams {
  readonly blob: Blob;
}

const BROWSER_DEPS: SessionDeps = {
  postEvent: postWalkthroughEvent,
  uploadChunk,
  startRecorder: startTakeRecorder,
  mimeTypes: supportedMimeTypes,
  newId: () => crypto.randomUUID(),
  now: () => performance.now(),
};

function failureText(error: unknown): string {
  if (error instanceof NoMicrophoneError) return MEDIA_MESSAGES.micLostAtStart;
  return error instanceof PermanentSendError ? error.message : USER_MESSAGES.unexpected;
}

class BrowserSessionController implements SessionController {
  readonly #token: string;
  readonly #timing: WalkthroughTiming;
  readonly #callbacks: SessionCallbacks;
  readonly #deps: SessionDeps;
  readonly #events;
  readonly #chunks;
  #stage: SessionStage = "idle";
  #recorder: TakeRecorder | null = null;
  #run: Run | null = null;
  #take: number | null = null;

  constructor({ token, timing, callbacks, deps }: ControllerOptions) {
    this.#token = token;
    this.#timing = timing;
    this.#callbacks = callbacks;
    this.#deps = { ...BROWSER_DEPS, ...deps };
    this.#events = createSendQueue({
      send: (event: WalkthroughEvent) => this.#deps.postEvent(this.#token, event),
      onStatus: this.#watch(callbacks.onSends),
    });
    this.#chunks = createSendQueue({
      send: ({ blob, ...chunk }: ChunkUpload) => this.#deps.uploadChunk(this.#token, chunk, blob),
      onStatus: this.#watch(callbacks.onUploads),
    });
  }

  async start(streams: TakeStreams, options: StartOptions = { readUsedMs: 0 }): Promise<void> {
    if (this.#stage !== "idle" && this.#stage !== "interrupted") return;
    this.#moveTo("starting");
    const mimeTypes = this.#deps.mimeTypes();
    if (mimeTypes === null) return this.#fail(MEDIA_MESSAGES.unsupported);
    try {
      const progress = await this.#events.push({ type: "start_take", clientId: this.#deps.newId(), mimeTypes });
      // Screen sharing may have stopped while the take opened.
      if (!this.#isStage("starting")) return;
      if (progress.nextIndex >= questionCountOf(this.#timing)) return this.#finish();
      this.#record(streams, mimeTypes, progress, options.readUsedMs);
    } catch (error: unknown) {
      this.#fail(failureText(error));
    }
  }

  tick(): void {
    if (this.#stage !== "recording" || this.#run === null) return;
    const step = advance(this.#run, this.#clock(), this.#timing);
    if (step.events.length > 0) this.#apply(step);
    else this.#callbacks.onRun(this.#run, this.#clock());
  }

  moveOn(): void {
    // The answer ends here: its last seconds go up now, not with the next chunk interval.
    if (this.#stage === "recording") this.flush();
    this.#act(moveOn);
  }

  goBack(): void {
    this.#act(goBack);
  }

  startAnswering(): void {
    this.#act(startAnswering);
  }

  interrupt(): void {
    if (this.#stage !== "recording" && this.#stage !== "starting") return;
    this.#stopRecorder();
    this.#run = null;
    this.#callbacks.onRun(null, 0);
    this.#moveTo("interrupted");
  }

  finishWithoutRecording(): Promise<void> {
    return this.#finish();
  }

  retryNow(): void {
    this.#events.retryNow();
    this.#chunks.retryNow();
  }

  flush(): void {
    this.#recorder?.flush();
  }

  dispose(): void {
    this.#stopRecorder();
  }

  #moveTo(next: SessionStage): void {
    this.#stage = next;
    this.#callbacks.onStage(next);
  }

  /** Reads the stage fresh; TypeScript would otherwise keep a narrowing across an await. */
  #isStage(stage: SessionStage): boolean {
    return this.#stage === stage;
  }

  /** Whole milliseconds into the take: the server stores offsets as integers. */
  #clock(): number {
    return this.#recorder === null ? 0 : Math.round(this.#deps.now() - this.#recorder.startedAtMs);
  }

  /** The last chunk still arrives after stop(); the upload queue takes it. */
  #stopRecorder(): void {
    void this.#recorder?.stop();
    this.#recorder = null;
  }

  #fail(message: string): void {
    if (this.#stage === "failed") return;
    this.#moveTo("failed");
    this.#callbacks.onFailure(message);
    this.#stopRecorder();
  }

  #watch(report: (status: QueueStatus) => void): (status: QueueStatus) => void {
    return (status) => {
      report(status);
      if (status.failure !== null) this.#fail(status.failure);
    };
  }

  /** Stops the recorders, waits for every chunk to arrive, then submits. */
  async #finish(): Promise<void> {
    if (this.#stage === "finishing" || this.#stage === "failed") return;
    this.#moveTo("finishing");
    try {
      await this.#recorder?.stop();
      this.#recorder = null;
      await this.#chunks.drained();
      await this.#events.push({ type: "complete" });
      this.#callbacks.onSubmitted();
    } catch (error: unknown) {
      this.#fail(failureText(error));
    }
  }

  /** A button on the question panel: only while recording, at the current offset. */
  #act(action: (run: Run, nowMs: number, timing: WalkthroughTiming) => Step): void {
    if (this.#stage === "recording" && this.#run !== null) this.#apply(action(this.#run, this.#clock(), this.#timing));
  }

  #apply(step: Step): void {
    const take = this.#take;
    if (take === null) return;
    this.#run = step.run;
    this.#callbacks.onRun(step.run, this.#clock());
    step.events.forEach((event) => this.#events.enqueue({ ...event, take }));
    if (step.run.stage === "finished") void this.#finish();
  }

  #record(streams: TakeStreams, mimeTypes: MimeTypes, progress: WalkthroughProgress, readUsedMs: number): void {
    const take = progress.take;
    if (take === null) throw new Error("The server opened no take");
    this.#take = take;
    this.#recorder = this.#deps.startRecorder(
      streams,
      mimeTypes,
      (chunk) => this.#chunks.enqueue({ ...chunk, take }),
      () => this.#fail(MEDIA_MESSAGES.recorderFailed),
    );
    this.#moveTo("recording");
    this.#apply(startRun(progress.nextIndex, 0, this.#timing, readUsedMs));
  }
}

export function createSessionController(options: ControllerOptions): SessionController {
  return new BrowserSessionController(options);
}
