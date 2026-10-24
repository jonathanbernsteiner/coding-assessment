import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { bootWorkspace, submitAssessment } from "../lib/services/index.ts";
import type { TranscriptionDeps } from "../lib/services/transcription.ts";
import { recordWalkthroughEvent } from "../lib/services/walkthrough.ts";
import type { ClipCutter } from "../lib/transcription/clips.ts";
import type { Transcriber } from "../lib/transcription/transcriber.ts";
import { NO_CLIPS, type QuestionTranscript } from "../lib/transcription/types.ts";
import { QUESTION_COUNT } from "./challenge.ts";
import type { TestContext } from "./helpers.ts";
import { startTakeEvent } from "./walkthrough-helpers.ts";

const ANSWER_MS = 30_000;
export const AUDIO = Buffer.from("fake mp3 bytes");

/** A cut answer waiting for its transcript, with its audio stored under `audioKey`. */
export function pendingAnswer(question: number, audioKey: string | null): QuestionTranscript {
  return {
    question,
    status: audioKey === null ? "silent" : "pending",
    take: 1,
    startMs: question * ANSWER_MS,
    endMs: question * ANSWER_MS + ANSWER_MS - 1_000,
    endReason: "next",
    durationSeconds: 29,
    clips: { ...NO_CLIPS, audio: audioKey === null ? null : { key: audioKey, bytes: AUDIO.byteLength } },
    text: "",
    segments: [],
    error: null,
    summary: null,
  };
}

export interface FakeCutter extends ClipCutter {
  readonly calls: string[];
}

/** Stores a fake audio clip per answer (question 2 silent) and records each call. */
export function fakeCutter(ctx: TestContext, failure?: Error): FakeCutter {
  const calls: string[] = [];
  return {
    calls,
    async cut(token) {
      calls.push(token);
      if (failure !== undefined) throw failure;
      const source = join(ctx.dataDir, "audio.mp3");
      await writeFile(source, AUDIO);
      return Promise.all(
        Array.from({ length: QUESTION_COUNT }, async (_, index) => {
          const question = index + 1;
          if (question === 2) return pendingAnswer(question, null);
          const stored = await ctx.deps.media.putFile(token, `q${question}-audio.mp3`, source);
          return pendingAnswer(question, stored.key);
        }),
      );
    },
  };
}

export interface FakeTranscriber extends Transcriber {
  readonly calls: number[];
}

/** Says "Answer <n>." for every clip, or throws `failure`. */
export function fakeTranscriber(failure?: Error): FakeTranscriber {
  const calls: number[] = [];
  return {
    modelId: "fake-transcriber",
    calls,
    async transcribe(_audio, fileName, durationSeconds) {
      calls.push(durationSeconds);
      if (failure !== undefined) throw failure;
      const text = `Answer ${fileName.replace(/^q(\d+).*$/, "$1")}.`;
      return { text, segments: [{ startSeconds: 0, endSeconds: durationSeconds, text }] };
    },
  };
}

export function transcriptionDeps(ctx: TestContext, overrides: Partial<TranscriptionDeps> = {}): TranscriptionDeps {
  return {
    invites: ctx.deps.invites,
    challenges: ctx.deps.challenges,
    transcripts: ctx.transcripts,
    media: ctx.deps.media,
    clips: fakeCutter(ctx),
    transcriber: fakeTranscriber(),
    now: ctx.clock.now,
    ...overrides,
  };
}

/** Boots and submits an invite; with `answers`, records a walkthrough of that many answers in one take. */
export async function submittedInvite(ctx: TestContext, answers: number = QUESTION_COUNT): Promise<string> {
  const invite = await ctx.newInvite();
  await bootWorkspace(ctx.deps, invite.token);
  await submitAssessment(ctx.deps, invite.token, "candidate");
  if (answers === 0) return invite.token;
  await recordWalkthroughEvent(ctx.deps, invite.token, startTakeEvent(0));
  for (let index = 0; index < answers; index += 1) {
    const at = index * ANSWER_MS;
    await recordWalkthroughEvent(ctx.deps, invite.token, { type: "question_shown", take: 1, index, atMs: at });
    await recordWalkthroughEvent(ctx.deps, invite.token, { type: "answer_started", take: 1, index, atMs: at + 1_000 });
    await recordWalkthroughEvent(ctx.deps, invite.token, { type: "question_ended", take: 1, index, atMs: at + 20_000, reason: "next" });
  }
  if (answers === QUESTION_COUNT) await recordWalkthroughEvent(ctx.deps, invite.token, { type: "complete" });
  return invite.token;
}
