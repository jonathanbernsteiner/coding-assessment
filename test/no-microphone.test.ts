/**
 * An answer whose recording holds no microphone is said as such on the review page, never as an
 * answer in which nothing was said.
 */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { transcriptNote } from "../components/review/answer-text.ts";
import { VIDEO_TEXT } from "../components/review/texts.ts";
import { createLocalStores } from "../lib/storage/stores.ts";
import { createClipCutter } from "../lib/transcription/clips.ts";
import { hasMicrophoneSignal, hasSpeech, NO_SIGNAL_DB } from "../lib/transcription/speech.ts";
import { NO_CLIPS, type QuestionTranscript } from "../lib/transcription/types.ts";
import { QUESTION_COUNT } from "./challenge.ts";
import { hasFfmpeg, type ScreenSound, storeRecordedTake, TAKE_TOKEN as TOKEN, THREE_ANSWERS } from "./recorded-take.ts";

const TOOLS = { ffmpegPath: "ffmpeg", ffprobePath: "ffprobe" };
/** Real video encoding: well past Vitest's 5 s default when the rest of the suite runs alongside. */
const FFMPEG_TEST_TIMEOUT_MS = 90_000;
const NEVER_REACHED = Array(QUESTION_COUNT - 3).fill("not_answered");

describe("the microphone signal", () => {
  it("is missing only when every window is digital silence, never for a quiet room", () => {
    expect(hasMicrophoneSignal([Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY])).toBe(false);
    expect(hasMicrophoneSignal([NO_SIGNAL_DB - 10, NO_SIGNAL_DB - 1])).toBe(false);
    const quietRoom = [-66, -62, -70, -61];
    expect(hasMicrophoneSignal(quietRoom)).toBe(true);
    expect(hasSpeech(quietRoom, 0.05)).toBe(false);
  });
});

describe("the review page's line for an answer without a microphone", () => {
  it("says no microphone was recorded, not that nothing was said", () => {
    const answer: QuestionTranscript = { question: 1, status: "no_microphone", take: 1, startMs: 500, endMs: 3_500, endReason: "next", durationSeconds: 3, clips: NO_CLIPS, text: "", segments: [], error: null };
    expect(transcriptNote(answer, { status: "ready" })).toBe("No microphone was recorded for this answer.");
    expect(VIDEO_TEXT.noMicrophone).not.toBe(VIDEO_TEXT.noAnswer);
    expect(transcriptNote({ ...answer, status: "silent" }, { status: "ready" })).toBe(VIDEO_TEXT.noAnswer);
  });
});

describe.skipIf(!hasFfmpeg())("answers cut from a take without a microphone", () => {
  let dataDir: string;
  afterEach(() => rm(dataDir, { recursive: true, force: true }));

  async function cutWith(sound: ScreenSound) {
    dataDir = await mkdtemp(join(tmpdir(), "no-mic-test-"));
    const stores = createLocalStores(dataDir);
    await storeRecordedTake(stores.recordings, dataDir, TOKEN, sound);
    return createClipCutter({ recordings: stores.recordings, media: stores.media, tools: TOOLS }).cut(TOKEN, THREE_ANSWERS, QUESTION_COUNT);
  }

  it("marks every answer of a take with no sound track as no_microphone, keeps its video and sends nothing to the transcriber", async () => {
    const answers = await cutWith("none");
    expect(answers.map((answer) => answer.status)).toEqual(["no_microphone", "no_microphone", "no_microphone", ...NEVER_REACHED]);
    expect(answers[0]?.clips.screen?.key).toBe(`${TOKEN}/q1-screen.mp4`);
    expect(answers[0]?.clips.camera).not.toBeNull();
    expect(answers.every((answer) => answer.clips.audio === null)).toBe(true);
  }, FFMPEG_TEST_TIMEOUT_MS);

  it("marks a sound track of digital silence (a microphone that ended behind Web Audio) as no_microphone", async () => {
    const answers = await cutWith("digital_silence");
    expect(answers.map((answer) => answer.status).slice(0, 3)).toEqual(["no_microphone", "no_microphone", "no_microphone"]);
  }, FFMPEG_TEST_TIMEOUT_MS);
});
