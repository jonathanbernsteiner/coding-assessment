import { appContext } from "../../../../lib/server/app-context.ts";
import { runCronJob } from "../../../../lib/server/cron.ts";
import { runRecordingRetention } from "../../../../lib/services/retention.ts";
import { createSettingsRepository } from "../../../../lib/settings/store.ts";

export const dynamic = "force-dynamic";

/**
 * Deletes walkthrough videos and clips older than Settings > Organisation's retention (six months by
 * default, never with "Keep"); vercel.json, daily. A setting it cannot read aborts the run: nothing is deleted.
 */
export async function GET(request: Request): Promise<Response> {
  const { config, deps } = appContext();
  return runCronJob(request, config, "Recording retention", () => runRecordingRetention(deps, createSettingsRepository(config.storage)));
}
