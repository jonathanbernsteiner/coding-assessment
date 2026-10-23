import type { AppConfig } from "../config.ts";
import { logError } from "../log.ts";
import { hasBearerSecret } from "./bearer.ts";

const HTTP_UNAUTHORIZED = 401;
const HTTP_SERVER_ERROR = 500;
const HTTP_UNAVAILABLE = 503;

/**
 * Vercel Cron calls with `Authorization: Bearer $CRON_SECRET`. Null when the request carries it;
 * otherwise the response to send. An unset secret keeps the route closed.
 */
export function cronRefusal(request: Request, config: AppConfig): Response | null {
  if (config.cronSecret === undefined) {
    return Response.json({ ok: false, error: "CRON_SECRET is not configured" }, { status: HTTP_UNAVAILABLE });
  }
  if (hasBearerSecret(request.headers.get("authorization"), config.cronSecret)) return null;
  return Response.json({ ok: false, error: "Unauthorized" }, { status: HTTP_UNAUTHORIZED });
}

/** Runs one cron job: refuses callers without the secret, logs failures, answers with the job's counts. */
export async function runCronJob<T extends object>(request: Request, config: AppConfig, label: string, job: () => Promise<T>): Promise<Response> {
  const refusal = cronRefusal(request, config);
  if (refusal !== null) return refusal;
  try {
    return Response.json({ ok: true, ...(await job()) });
  } catch (error: unknown) {
    logError(label, error);
    return Response.json({ ok: false, error: `${label} failed` }, { status: HTTP_SERVER_ERROR });
  }
}
