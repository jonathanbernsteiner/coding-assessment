/**
 * The origin for links in emails that someone without a login can trigger (Forgot password). The
 * Host header is the client's to choose, so it only counts when it names one of our own deployments:
 * APP_BASE_URL, the Vercel deployment and branch URLs, or localhost in development. Anything else
 * gets APP_BASE_URL, so nobody can make the app email a reset link that points at their own site.
 */
import { requestOrigin } from "./request-origin.ts";

type Env = Readonly<Record<string, string | undefined>>;

const VERCEL_HOST_VARIABLES = ["VERCEL_URL", "VERCEL_BRANCH_URL", "VERCEL_PROJECT_PRODUCTION_URL"] as const;
const LOCAL_HOST_PATTERN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;

function originOf(url: string): string | null {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

export function trustedOrigins(appBaseUrl: string, env: Env): ReadonlySet<string> {
  const vercel = VERCEL_HOST_VARIABLES.map((name) => env[name]).flatMap((host) => (host === undefined || host === "" ? [] : [`https://${host}`]));
  return new Set([appBaseUrl, ...vercel].map(originOf).filter((origin) => origin !== null));
}

/** `candidate` when it is one of ours, else APP_BASE_URL's origin. */
export function pickTrustedOrigin(candidate: string, appBaseUrl: string, env: Env): string {
  const fallback = originOf(appBaseUrl) ?? appBaseUrl;
  if (trustedOrigins(appBaseUrl, env).has(candidate)) return candidate;
  return env.NODE_ENV !== "production" && LOCAL_HOST_PATTERN.test(candidate) ? candidate : fallback;
}

export async function trustedRequestOrigin(appBaseUrl: string, env: Env = process.env): Promise<string> {
  return pickTrustedOrigin(await requestOrigin(appBaseUrl), appBaseUrl, env);
}
