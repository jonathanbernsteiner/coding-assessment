import { loadConfig } from "../../../../lib/config.ts";
import { runCronJob } from "../../../../lib/server/cron.ts";
import { createTranscriptionDeps } from "../../../../lib/server/transcription-context.ts";
import { sweepTranscriptions } from "../../../../lib/services/transcription-sweep.ts";
import { createStores } from "../../../../lib/storage/stores.ts";

export const dynamic = "force-dynamic";
/** One walkthrough per call: clips cut in a media sandbox, then the answers transcribed. */
export const maxDuration = 800;

/** Retries transcriptions the trigger after a walkthrough missed or lost (vercel.json, every 5 minutes). */
export async function GET(request: Request): Promise<Response> {
  const config = loadConfig();
  return runCronJob(request, config, "Transcription sweep", () => sweepTranscriptions(createTranscriptionDeps(config, createStores(config.storage))));
}
