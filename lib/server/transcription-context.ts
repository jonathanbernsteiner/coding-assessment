import type { AppConfig } from "../config.ts";
import { createOpenAiClient } from "../model-access/openai.ts";
import type { TranscriptionDeps } from "../services/transcription.ts";
import type { Stores } from "../storage/stores.ts";
import { type ClipCutter, createClipCutter, createHostedClipCutter } from "../transcription/clips.ts";
import { DEFAULT_SUMMARY_MODEL } from "../transcription/models.ts";
import { createOpenAiTranscriber } from "../transcription/openai-transcriber.ts";
import { createOpenAiSummarizer } from "../transcription/summaries.ts";
import { openSandboxHost } from "../transcription/sandbox-host.ts";

/** ffmpeg on this machine (dev, scripts) or in a media sandbox (MEDIA_TOOLS=sandbox, hosting). */
function clipCutter(config: AppConfig, stores: Stores): ClipCutter {
  const { transcription } = config;
  if (transcription.mediaTools === "sandbox") {
    return createHostedClipCutter({ ...stores, openHost: () => openSandboxHost(transcription.mediaSnapshotId) });
  }
  const tools = { ffmpegPath: transcription.ffmpegPath, ffprobePath: transcription.ffprobePath };
  return createClipCutter({ recordings: stores.recordings, media: stores.media, tools });
}

/** The real pipeline: ffmpeg cuts the clips, OpenAI transcribes them. */
export function createTranscriptionDeps(config: AppConfig, stores: Stores, now: () => Date = () => new Date()): TranscriptionDeps {
  return {
    invites: stores.invites,
    challenges: stores.challenges,
    transcripts: stores.transcripts,
    media: stores.media,
    clips: clipCutter(config, stores),
    transcriber: createOpenAiTranscriber(() => createOpenAiClient(), config.transcription.transcribeModel),
    summarizer: createOpenAiSummarizer(() => createOpenAiClient(), DEFAULT_SUMMARY_MODEL),
    now,
  };
}
