import { appContext } from "../../../../lib/server/app-context.ts";
import { runCronJob } from "../../../../lib/server/cron.ts";
import { deleteExpiredRecordings } from "../../../../lib/services/retention.ts";
import { loadOrganisation } from "../../../../lib/settings/organisation.ts";
import { createSettingsRepository } from "../../../../lib/settings/store.ts";

export const dynamic = "force-dynamic";

/** Deletes walkthrough videos and clips older than Settings > Organisation's retention (six months by default, never with "Keep"); vercel.json, daily. */
export async function GET(request: Request): Promise<Response> {
  const { config, deps } = appContext();
  return runCronJob(request, config, "Recording retention", async () => {
    const { retentionMonths } = await loadOrganisation(createSettingsRepository(config.storage));
    return deleteExpiredRecordings(deps, retentionMonths);
  });
}
