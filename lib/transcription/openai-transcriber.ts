import type OpenAI from "openai";
import { toFile } from "openai";
import type { TranscriptionSegment } from "openai/resources/audio/transcriptions";
import { TIMESTAMP_TRANSCRIBE_MODELS } from "./models.ts";
import { sentenceSegments } from "./sentences.ts";
import type { Transcriber, TranscriberResult } from "./transcriber.ts";
import { TRANSCRIPTION_PROMPT } from "./vocabulary.ts";

const AUDIO_MEDIA_TYPE = "audio/mpeg";
/*
 * A segment is probably not speech when Whisper itself doubts there is speech and is unsure of
 * the words. Its own defaults (0.6 and -1) let its silence phrases through: on room noise,
 * "Thank you for watching!" came back with 0.51 to 0.74 and -0.76 to -0.90. Spoken answers, also
 * soft ones in that room, stayed at -0.4 or better, some with a no speech probability of 0.8.
 */
const NO_SPEECH_PROBABILITY = 0.5;
const LOW_CONFIDENCE_LOGPROB = -0.7;

function isProbablyNotSpeech(segment: TranscriptionSegment): boolean {
  return segment.no_speech_prob > NO_SPEECH_PROBABILITY && segment.avg_logprob < LOW_CONFIDENCE_LOGPROB;
}

async function withTimestamps(client: OpenAI, modelId: string, file: File): Promise<TranscriberResult> {
  const result = await client.audio.transcriptions.create({
    file,
    model: modelId,
    response_format: "verbose_json",
    // Asking for words as well makes whisper-1 time segments to the word; segments alone come back in whole seconds.
    timestamp_granularities: ["segment", "word"],
    prompt: TRANSCRIPTION_PROMPT,
  });
  const heard = (result.segments ?? [])
    .filter((segment) => !isProbablyNotSpeech(segment))
    .map((segment) => ({ startSeconds: segment.start, endSeconds: segment.end, text: segment.text.trim() }));
  const segments = sentenceSegments(heard, result.words ?? []);
  return { text: heard.map((segment) => segment.text).join(" "), segments };
}

/** Models without timestamps: the whole answer becomes one segment starting at 0:00. */
async function textOnly(client: OpenAI, modelId: string, file: File, durationSeconds: number): Promise<TranscriberResult> {
  const result = await client.audio.transcriptions.create({ file, model: modelId, response_format: "json", prompt: TRANSCRIPTION_PROMPT });
  const text = result.text.trim();
  return { text, segments: text === "" ? [] : [{ startSeconds: 0, endSeconds: durationSeconds, text }] };
}

/** `client` is called per request, so a missing key fails the transcription run, not the server start. */
export function createOpenAiTranscriber(client: () => OpenAI, modelId: string): Transcriber {
  return {
    modelId,
    async transcribe(audio, fileName, durationSeconds) {
      const file = await toFile(audio, fileName, { type: AUDIO_MEDIA_TYPE });
      if (TIMESTAMP_TRANSCRIBE_MODELS.has(modelId)) return withTimestamps(client(), modelId, file);
      return textOnly(client(), modelId, file, durationSeconds);
    },
  };
}
