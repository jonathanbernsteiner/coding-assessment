import { after } from "next/server";
import { loadConfig } from "../config.ts";
import { logError } from "../log.ts";
import { attempt, tokenHint } from "../services/common.ts";
import type { TranscribeMode } from "../services/transcription.ts";
import { createStores } from "../storage/stores.ts";

/**
 * Starts cutting and transcribing once the response has gone out, so neither the candidate's
 * Done page nor a reviewer's Retry waits for it. auto (after the walkthrough's last event): a
 * resent "complete" does nothing twice. force (Retry on the review page): runs again from the start.
 */
export function transcribeAfterResponse(token: string, mode: TranscribeMode = "auto"): void {
  after(async () => {
    const done = await attempt(async () => {
      // Loaded here, not at the top: the OpenAI client and ffmpeg glue weigh on every cold start of the pages that import this trigger otherwise.
      const [{ createTranscriptionDeps }, { transcribeWalkthrough }] = await Promise.all([import("./transcription-context.ts"), import("../services/transcription.ts")]);
      const config = loadConfig();
      return transcribeWalkthrough(createTranscriptionDeps(config, createStores(config.storage)), token, mode);
    });
    if (!done.ok) logError(`Transcription (${mode}) of invite ${tokenHint(token)}`, done.error);
  });
}
