import { after } from "next/server";
import { loadConfig } from "../config.ts";
import { logError } from "../log.ts";
import { attempt, tokenHint } from "../services/common.ts";
import { transcribeWalkthrough } from "../services/transcription.ts";
import { createLocalStores } from "../storage/stores.ts";
import { createTranscriptionDeps } from "./transcription-context.ts";

/**
 * Starts cutting and transcribing once the response to the walkthrough's last event has gone
 * out, so the candidate's Done page never waits for it. A resent "complete" does nothing twice.
 */
export function transcribeAfterResponse(token: string): void {
  after(async () => {
    const done = await attempt(async () => {
      const config = loadConfig();
      return transcribeWalkthrough(createTranscriptionDeps(config, createLocalStores(config.dataDir)), token, "auto");
    });
    if (!done.ok) logError(`Automatic transcription of invite ${tokenHint(token)}`, done.error);
  });
}
