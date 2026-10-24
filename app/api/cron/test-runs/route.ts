import { loadConfig } from "../../../../lib/config.ts";
import { runCronJob } from "../../../../lib/server/cron.ts";
import { deleteExpiredTestRuns } from "../../../../lib/services/test-runs.ts";
import { createStores } from "../../../../lib/storage/stores.ts";

export const dynamic = "force-dynamic";

/** Deletes "Test runs" test runs older than 24 hours with all their files (vercel.json, hourly). */
export async function GET(request: Request): Promise<Response> {
  const config = loadConfig();
  return runCronJob(request, config, "Test run cleanup", () => deleteExpiredTestRuns({ ...createStores(config.storage), now: () => new Date() }));
}
