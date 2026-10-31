import OpenAI from "openai";
import { describe, expect, it } from "vitest";
import { createOpenAiClient, describeOpenAiError, hasOpenAiKey, MissingApiKeyError } from "../lib/model-access/openai.ts";
import type { MediaStore } from "../lib/storage/media-store.ts";
import { createOpenAiTranscriber } from "../lib/transcription/openai-transcriber.ts";
import { transcribeAnswers } from "../lib/transcription/transcribe-answers.ts";
import { SAMPLE } from "./challenge.ts";
import { pendingAnswer } from "./transcription-helpers.ts";

type Body = Record<string, unknown>;
const AUDIO = Buffer.from("mp3 bytes");
/** Words of the challenge's transcriptionHint that no candidate said in the clips below. */
const HINT_WORDS = SAMPLE.transcriptionHint.match(/[A-Za-z][\w-]{5,}/g) ?? [];

function fakeAudio(result: Body) {
  const bodies: Body[] = [];
  const client = { audio: { transcriptions: { create: async (body: Body) => (bodies.push(body), result) } } } as unknown as OpenAI;
  return { client, bodies };
}

/**
 * whisper-1 on a real near silent answer: handed a prompt, it wrote the
 * prompt's opening as speech, at signals the segment filter keeps; without one it wrote "you".
 */
function promptCopyingModel() {
  const bodies: Body[] = [];
  const create = async (body: Body) => {
    bodies.push(body);
    const prompt = typeof body.prompt === "string" ? body.prompt : null;
    const segment = prompt === null ? { text: " you", no_speech_prob: 0.94, avg_logprob: -0.51 } : { text: ` ${prompt}`, no_speech_prob: 0.92, avg_logprob: -0.33 };
    return { text: segment.text, segments: [{ start: 0, end: 1.3, ...segment }], words: [], duration: 8 };
  };
  return { client: { audio: { transcriptions: { create } } } as unknown as OpenAI, bodies };
}

describe("OpenAI transcriber", () => {
  it("asks whisper-1 for word-precise segment timestamps from the audio alone, and drops segments that are really silence", async () => {
    const segments = [
      { start: 0, end: 4.2, text: " We need audit logs.", no_speech_prob: 0.01, avg_logprob: -0.2 },
      { start: 4.2, end: 9, text: " Thank you.", no_speech_prob: 0.9, avg_logprob: -1.4 },
    ];
    const { client, bodies } = fakeAudio({ text: "We need audit logs. Thank you.", segments, duration: 9 });
    const result = await createOpenAiTranscriber(() => client, "whisper-1").transcribe(AUDIO, "q1-audio.mp3", 9);
    expect(bodies[0]).toMatchObject({ model: "whisper-1", response_format: "verbose_json", timestamp_granularities: ["segment", "word"] });
    expect(bodies[0]).not.toHaveProperty("prompt");
    expect(result).toEqual({ text: "We need audit logs.", segments: [{ startSeconds: 0, endSeconds: 4.2, text: "We need audit logs." }] });
  });

  it("drops the silence phrase Whisper writes for room noise, and keeps speech it doubted but heard well", async () => {
    // What whisper-1 returned for room noise of a test walkthrough, and for the last sentence of a synthetic sample answer.
    const noise = { start: 8.2, end: 8.8, text: " Thank you for watching!", no_speech_prob: 0.511, avg_logprob: -0.839 };
    const spoken = { start: 53, end: 58.6, text: " You can't change a function without knowing what save does.", no_speech_prob: 0.81, avg_logprob: -0.391 };
    const transcribe = (segments: readonly Body[]) => createOpenAiTranscriber(() => fakeAudio({ text: "", segments, duration: 60 }).client, "whisper-1").transcribe(AUDIO, "q1-audio.mp3", 60);
    expect(await transcribe([noise])).toEqual({ text: "", segments: [] });
    expect((await transcribe([spoken])).text).toBe("You can't change a function without knowing what save does.");
  });

  it("drops what Whisper only found by sampling again while it doubted any speech, or wrote while all but sure there was none, and keeps speech heard at temperature 0", async () => {
    // whisper-1 without a prompt on room noise: a Chinese video sign-off, a confident caption; then speech 30 dB under a normal recording in that noise.
    const drifted = { start: 0, end: 16, text: " 請不吝點贊訂閱轉發打賞支持明鏡與點點欄目", no_speech_prob: 0.58, avg_logprob: -0.45, temperature: 0.8 };
    const caption = { start: 0, end: 16, text: " MING PAO CANADA // MING PAO TORONTO", no_speech_prob: 0.94, avg_logprob: -0.29, temperature: 0 };
    const soft = { start: 2, end: 9, text: " The duplicate orders come from the retry helper.", no_speech_prob: 0.41, avg_logprob: -0.29, temperature: 0 };
    const doubtedButHeard = { start: 53, end: 58.6, text: " You can't change a function without knowing what save does.", no_speech_prob: 0.81, avg_logprob: -0.391, temperature: 0 };
    const transcribe = (segments: readonly Body[]) => createOpenAiTranscriber(() => fakeAudio({ text: "", segments, duration: 60 }).client, "whisper-1").transcribe(AUDIO, "q1-audio.mp3", 60);
    expect(await transcribe([drifted])).toEqual({ text: "", segments: [] });
    expect(await transcribe([caption])).toEqual({ text: "", segments: [] });
    expect((await transcribe([soft, doubtedButHeard])).text).toBe("The duplicate orders come from the retry helper. You can't change a function without knowing what save does.");
  });

  it("makes one segment at 0:00 for models without timestamps", async () => {
    const { client, bodies } = fakeAudio({ text: " Plain text. " });
    const result = await createOpenAiTranscriber(() => client, "gpt-transcribe").transcribe(AUDIO, "q1-audio.mp3", 12);
    expect(bodies[0]).toMatchObject({ model: "gpt-transcribe", response_format: "json" });
    expect(bodies[0]).not.toHaveProperty("prompt");
    expect(result.segments).toEqual([{ startSeconds: 0, endSeconds: 12, text: "Plain text." }]);
  });

  it("gives a model that writes its prompt into quiet audio no prompt, so a quiet answer stays silent and holds none of the challenge's terms", async () => {
    const media = { read: async () => AUDIO } as unknown as MediaStore;
    for (const model of ["whisper-1", "gpt-transcribe"]) {
      const { client, bodies } = promptCopyingModel();
      const [answer] = await transcribeAnswers(createOpenAiTranscriber(() => client, model), media, [{ ...pendingAnswer(4, "t/q4-audio.mp3"), durationSeconds: 8 }]);
      expect(bodies.map((body) => "prompt" in body)).toEqual([false]);
      expect(answer).toMatchObject({ status: "silent", text: "", segments: [] });
      expect(HINT_WORDS.length).toBeGreaterThan(10);
      const said = `${answer?.text ?? ""} ${JSON.stringify(answer?.segments ?? [])}`;
      for (const word of HINT_WORDS) expect(said).not.toContain(word);
    }
  });
});

describe("OpenAI access", () => {
  it("needs OPENAI_API_KEY and says where to put it", () => {
    expect(hasOpenAiKey({})).toBe(false);
    expect(hasOpenAiKey({ OPENAI_API_KEY: "  " })).toBe(false);
    expect(() => createOpenAiClient({})).toThrow(MissingApiKeyError);
    expect(describeOpenAiError(new MissingApiKeyError())).toMatch(/\.env\.local/);
  });

  it("explains provider errors without leaking details", () => {
    const quota = new OpenAI.RateLimitError(429, { code: "insufficient_quota", message: "quota" }, "quota", new Headers());
    const auth = new OpenAI.AuthenticationError(401, { message: "bad key" }, "bad key", new Headers());
    expect(describeOpenAiError(quota)).toMatch(/out of credit/);
    expect(describeOpenAiError(auth)).toMatch(/rejected OPENAI_API_KEY/);
    expect(describeOpenAiError(new Error("other"))).toBeNull();
  });
});
