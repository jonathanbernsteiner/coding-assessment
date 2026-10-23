import { appContext } from "../../../../lib/server/app-context.ts";
import { runCronJob } from "../../../../lib/server/cron.ts";
import { sweepDueInvites } from "../../../../lib/services/sync.ts";

export const dynamic = "force-dynamic";
/** Each due invite is collected from its sandbox (tarball and git log), in parallel. */
export const maxDuration = 300;

/**
 * Submits every invite whose time is up, also when nobody has the page open. Vercel Cron calls
 * it every minute (vercel.json), so collection happens well before the 35 minute sandbox timeout.
 */
export async function GET(request: Request): Promise<Response> {
  const { config, deps } = appContext();
  return runCronJob(request, config, "Auto-submit sweep", () => sweepDueInvites(deps));
}
