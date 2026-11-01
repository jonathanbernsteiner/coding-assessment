import { describe, expect, it } from "vitest";
import { MEDIA_MESSAGES, NoMicrophoneError } from "../lib/media/messages.ts";
import { PermanentSendError } from "../lib/walkthrough/client/send-queue.ts";
import { createSessionController, type SessionStage } from "../lib/walkthrough/client/session-controller.ts";
import type { RecordedChunk, TakeStreams } from "../lib/walkthrough/client/take-recorder.ts";
import { applyEvent, progressOf } from "../lib/walkthrough/progress.ts";
import { QUESTION_COUNT } from "./challenge.ts";
import { type ChunkParams, type Walkthrough, type WalkthroughEvent, walkthroughEventSchema } from "../lib/walkthrough/schema.ts";
import { START } from "./helpers.ts";
import { MIME_TYPES, TAKE_IDS, TIMING } from "./walkthrough-helpers.ts";

const STREAMS = {} as TakeStreams;
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Sequence numbers of flushed chunks, apart from the one each stop hands over. */
const FLUSH_SEQ_START = 100;

/** A server made of the real sequencing rules, a recorder that hands over one chunk per stop and per flush, and a fake clock. */
function harness() {
  let walkthrough: Walkthrough | null = null;
  let nowMs = 0;
  let ids = 0;
  let flushes = 0;
  const log: string[] = [];
  const stages: SessionStage[] = [];
  const uploaded: ChunkParams[] = [];
  let submitted = false;

  const controller = createSessionController({
    token: "a".repeat(64),
    timing: TIMING,
    callbacks: {
      onStage: (stage) => stages.push(stage),
      onRun: () => undefined,
      onFailure: (message) => log.push(`failure: ${message}`),
      onUploads: () => undefined,
      onSends: () => undefined,
      onSubmitted: () => {
        submitted = true;
      },
    },
    deps: {
      postEvent: async (_token, event: WalkthroughEvent) => {
        // Validated like the route does, so fractional offsets would be refused here too.
        const result = applyEvent(walkthrough, walkthroughEventSchema.parse(event), START, QUESTION_COUNT);
        // Like the real route: a refused event is a 409, which the browser does not retry.
        if (!result.ok) throw new PermanentSendError(result.reason);
        walkthrough = result.walkthrough;
        log.push(event.type);
        return progressOf(walkthrough);
      },
      uploadChunk: async (_token, chunk) => {
        uploaded.push(chunk);
        log.push(`chunk ${chunk.take}/${chunk.track}`);
      },
      startRecorder: (_streams, _mimeTypes, onChunk: (chunk: RecordedChunk) => void) => ({
        startedAtMs: nowMs,
        flush: () => {
          onChunk({ track: "screen", seq: FLUSH_SEQ_START + flushes, blob: new Blob(["f"]) });
          flushes += 1;
          log.push("flush");
        },
        stop: async () => {
          onChunk({ track: "screen", seq: 0, blob: new Blob(["s"]) });
          onChunk({ track: "camera", seq: 0, blob: new Blob(["c"]) });
        },
      }),
      mimeTypes: () => MIME_TYPES,
      newId: () => TAKE_IDS[ids++] ?? TAKE_IDS[0],
      now: () => nowMs,
    },
  });

  /** Steps of 10.3 ms, so offsets are fractional like performance.now() and must be rounded. */
  const runFor = async (ms: number, stepMs: number = 10.3) => {
    for (let elapsed = 0; elapsed < ms; elapsed += stepMs) {
      nowMs += stepMs;
      controller.tick();
      await settle();
    }
  };
  return { controller, runFor, log, stages, uploaded, current: () => walkthrough, isSubmitted: () => submitted, flushes: () => flushes };
}

describe("session controller", () => {
  it("records every question, uploads the last chunks, then submits by itself", async () => {
    const h = harness();
    await h.controller.start(STREAMS);
    await h.runFor(TIMING.readMs + 50);
    h.controller.moveOn(); // question 1 ends early
    await h.runFor(2_000);
    await settle();

    expect(h.isSubmitted()).toBe(true);
    expect(h.current()).toMatchObject({ status: "submitted" });
    expect(h.current()?.questions.map((q) => q.endReason)).toEqual(["next", ...Array(QUESTION_COUNT - 1).fill("time_up")]);
    const completeAt = h.log.indexOf("complete");
    expect(h.log.slice(0, completeAt)).toEqual(expect.arrayContaining(["chunk 1/screen", "chunk 1/camera"]));
    expect(h.stages).toEqual(["starting", "recording", "finishing"]);
  });

  it("opens a new take after screen sharing stopped and continues at the next question", async () => {
    const h = harness();
    await h.controller.start(STREAMS);
    await h.runFor(TIMING.readMs + 10); // answering question 1
    h.controller.interrupt();
    await settle();
    expect(h.stages.at(-1)).toBe("interrupted");

    await h.controller.start(STREAMS);
    await settle();
    expect(h.current()?.takes).toHaveLength(2);
    expect(h.current()?.questions.map((q) => [q.index, q.take, q.endReason])).toEqual([
      [0, 1, "interrupted"],
      [1, 2, null],
    ]);
    expect(h.uploaded).toContainEqual({ take: 1, track: "screen", seq: 0 });
  });

  it("starts answering early, goes back with Previous and stores every visit with whole millisecond offsets", async () => {
    const h = harness();
    await h.controller.start(STREAMS);
    await h.runFor(5);
    h.controller.startAnswering(); // question 1, before its read time is up
    await h.runFor(30);
    h.controller.moveOn();
    await h.runFor(TIMING.readMs + 10); // question 2 answering
    h.controller.goBack();
    await h.runFor(20);
    h.controller.moveOn();
    await settle();

    const visits = h.current()?.questions ?? [];
    expect(visits.map((visit) => [visit.index, visit.endReason])).toEqual([
      [0, "next"],
      [1, "previous"],
      [0, "next"],
      [1, null],
    ]);
    expect(visits[0]?.answerStartedAtMs).toBeLessThan(TIMING.readMs);
    expect(visits[2]?.answerStartedAtMs).toBe(visits[2]?.shownAtMs);
    for (const visit of visits) {
      expect(Number.isInteger(visit.shownAtMs) && Number.isInteger(visit.answerStartedAtMs ?? 0)).toBe(true);
    }
    expect(h.log.some((line) => line.startsWith("failure"))).toBe(false);
  });

  it("flushes the recorders before Next, so the answer's last seconds are a chunk before it ends", async () => {
    const h = harness();
    await h.controller.start(STREAMS);
    await h.runFor(TIMING.readMs + 50); // answering question 1
    h.controller.moveOn();
    await settle();

    expect(h.flushes()).toBe(1);
    expect(h.log.indexOf("flush")).toBeLessThan(h.log.lastIndexOf("question_ended"));
    expect(h.uploaded).toContainEqual({ take: 1, track: "screen", seq: FLUSH_SEQ_START });
  });

  it("flushes on demand while recording and does nothing without a recorder", async () => {
    const h = harness();
    h.controller.flush(); // nothing records yet
    expect(h.flushes()).toBe(0);
    await h.controller.start(STREAMS);
    h.controller.flush(); // the page is hidden or unloads
    await settle();
    expect(h.flushes()).toBe(1);
    expect(h.uploaded).toContainEqual({ take: 1, track: "screen", seq: FLUSH_SEQ_START });
  });

  it("only submits when every answer is in already", async () => {
    const h = harness();
    await h.controller.finishWithoutRecording();
    expect(h.isSubmitted()).toBe(false);
    expect(h.stages.at(-1)).toBe("failed");
  });
});

describe("a take without a live microphone", () => {
  it("fails with the microphone's message and never records", async () => {
    const failures: string[] = [];
    const stages: SessionStage[] = [];
    let walkthrough: Walkthrough | null = null;
    const controller = createSessionController({
      token: "a".repeat(64),
      timing: TIMING,
      callbacks: { onStage: (stage) => stages.push(stage), onRun: () => undefined, onFailure: (message) => failures.push(message), onUploads: () => undefined, onSends: () => undefined, onSubmitted: () => undefined },
      deps: {
        postEvent: async (_token, event: WalkthroughEvent) => {
          const result = applyEvent(walkthrough, walkthroughEventSchema.parse(event), START, QUESTION_COUNT);
          if (!result.ok) throw new PermanentSendError(result.reason);
          walkthrough = result.walkthrough;
          return progressOf(walkthrough);
        },
        uploadChunk: async () => undefined,
        startRecorder: () => {
          throw new NoMicrophoneError("The take has no live microphone track");
        },
        mimeTypes: () => MIME_TYPES,
        newId: () => TAKE_IDS[0],
        now: () => 0,
      },
    });
    await controller.start(STREAMS);
    expect(stages).toEqual(["starting", "failed"]);
    expect(failures).toEqual([MEDIA_MESSAGES.micLostAtStart]);
  });
});
