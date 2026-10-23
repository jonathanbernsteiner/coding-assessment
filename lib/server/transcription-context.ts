import type { AppConfig } from "../config.ts";
import { createOpenAiClient } from "../model-access/openai.ts";
import type { TranscriptionDeps } from "../services/transcription.ts";
import type { Stores } from "../storage/stores.ts";
import { createClipCutter } from "../transcription/clips.ts";
import { createOpenAiTranscriber } from "../transcription/openai-transcriber.ts";

/** The real pipeline: ffmpeg cuts the clips, OpenAI transcribes them. */
export function createTranscriptionDeps(config: AppConfig, stores: Stores, now: () => Date = () => new Date()): TranscriptionDeps {
  const { transcription } = config;
  const tools = { ffmpegPath: transcription.ffmpegPath, ffprobePath: transcription.ffprobePath };
  return {
    invites: stores.invites,
    transcripts: stores.transcripts,
    media: stores.media,
    clips: createClipCutter({ recordings: stores.recordings, media: stores.media, tools }),
    transcriber: createOpenAiTranscriber(() => createOpenAiClient(), transcription.transcribeModel),
    now,
  };
}
