import { logError } from "../../../../lib/log.ts";
import { appContext } from "../../../../lib/server/app-context.ts";
import { hasBearerSecret } from "../../../../lib/server/bearer.ts";
import { sweepDueInvites } from "../../../../lib/services/sync.ts";

export const dynamic = "force-dynamic";

const HTTP_UNAUTHORIZED = 401;
const HTTP_SERVER_ERROR = 500;
const HTTP_UNAVAILABLE = 503;

/**
 * Submits every invite whose time is up, also when nobody has the page open.
 * Meant for Vercel Cron (it sends `Authorization: Bearer $CRON_SECRET`); run it
 * at least every few minutes so collection happens before the 35 minute sandbox timeout.
 */
export async function GET(request: Request): Promise<Response> {
  const { config, deps } = appContext();
  if (config.cronSecret === undefined) {
    return Response.json({ ok: false, error: "CRON_SECRET is not configured" }, { status: HTTP_UNAVAILABLE });
  }
  if (!hasBearerSecret(request.headers.get("authorization"), config.cronSecret)) {
    return Response.json({ ok: false, error: "Unauthorized" }, { status: HTTP_UNAUTHORIZED });
  }
  try {
    return Response.json({ ok: true, ...(await sweepDueInvites(deps)) });
  } catch (error: unknown) {
    logError("Auto-submit sweep", error);
    return Response.json({ ok: false, error: "Sweep failed" }, { status: HTTP_SERVER_ERROR });
  }
}
