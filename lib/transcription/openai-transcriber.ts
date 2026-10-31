import type OpenAI from "openai";
import { toFile } from "openai";
import type { TranscriptionSegment } from "openai/resources/audio/transcriptions";
import { TIMESTAMP_TRANSCRIBE_MODELS } from "./models.ts";
import { sentenceSegments } from "./sentences.ts";
import type { Transcriber, TranscriberResult } from "./transcriber.ts";

const AUDIO_MEDIA_TYPE = "audio/mpeg";
/*
 * No `prompt`: whisper-1 copies its prompt into quiet audio. With the challenge's transcriptionHint
 * as prompt, a real near silent answer came back once in three as "The
 * software engineer explains a cleanup plan for a Python codebase." twice over, the hint's own
 * opening, at a no speech probability of 0.92 and a log probability of -0.33, which the filter
 * below keeps. Without a prompt the same clip and generated silence give only "you", "." or
 * "Thank you.", which hallucinations.ts drops, and spoken answers came back word for word the same.
 */
/*
 * A segment is probably not speech when Whisper itself doubts there is speech and is unsure of
 * the words, or only found words by sampling again at a higher temperature. Its own defaults (0.6
 * and -1) let its silence phrases through: on room noise, "Thank you for watching!" came back with
 * 0.51 to 0.74 and -0.76 to -0.90. Spoken answers, also soft ones in that room, stayed at -0.4 or
 * better, some with a no speech probability of 0.8. Without a prompt, room noise also drifts into
 * other languages: 4 of 40 runs gave a Chinese video sign-off at -0.44 to -0.52, every
 * one sampled at 0.6 or 0.8 with a no speech probability of 0.58; speech, down to 30 dB under a
 * normal recording in that noise, always came at temperature 0. Rarer still (2 of 100 runs), it
 * wrote a confident line at temperature 0 ("MING PAO CANADA", -0.29) while all but sure there was
 * no speech (0.94, 0.95); speech without a prompt stayed at 0.41 or under, also after a 25 s pause.
 */
const NO_SPEECH_PROBABILITY = 0.5;
const LOW_CONFIDENCE_LOGPROB = -0.7;
const NO_SPEECH_ALL_BUT_SURE = 0.9;

function isProbablyNotSpeech(segment: TranscriptionSegment): boolean {
  if (segment.no_speech_prob > NO_SPEECH_ALL_BUT_SURE) return true;
  const isResampled = segment.temperature > 0;
  return segment.no_speech_prob > NO_SPEECH_PROBABILITY && (segment.avg_logprob < LOW_CONFIDENCE_LOGPROB || isResampled);
}

async function withTimestamps(client: OpenAI, modelId: string, file: File): Promise<TranscriberResult> {
  const result = await client.audio.transcriptions.create({
    file,
    model: modelId,
    response_format: "verbose_json",
    // Asking for words as well makes whisper-1 time segments to the word; segments alone come back in whole seconds.
    timestamp_granularities: ["segment", "word"],
  });
  const heard = (result.segments ?? [])
    .filter((segment) => !isProbablyNotSpeech(segment))
    .map((segment) => ({ startSeconds: segment.start, endSeconds: segment.end, text: segment.text.trim() }));
  const segments = sentenceSegments(heard, result.words ?? []);
  return { text: heard.map((segment) => segment.text).join(" "), segments };
}

/** Models without timestamps: the whole answer becomes one segment starting at 0:00. */
async function textOnly(client: OpenAI, modelId: string, file: File, durationSeconds: number): Promise<TranscriberResult> {
  const result = await client.audio.transcriptions.create({ file, model: modelId, response_format: "json" });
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
