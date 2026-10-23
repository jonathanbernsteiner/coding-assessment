import { appContext } from "../../../../lib/server/app-context.ts";
import { runCronJob } from "../../../../lib/server/cron.ts";
import { deleteExpiredRecordings } from "../../../../lib/services/retention.ts";

export const dynamic = "force-dynamic";

/** Deletes walkthrough videos and clips older than six months (vercel.json, daily). */
export async function GET(request: Request): Promise<Response> {
  const { config, deps } = appContext();
  return runCronJob(request, config, "Recording retention", () => deleteExpiredRecordings(deps));
}
