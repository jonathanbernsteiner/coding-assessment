import { headers } from "next/headers";
import { pickTrustedOrigin } from "./trusted-origin.ts";

const HOST_PATTERN = /^[a-z0-9.-]+(:\d{1,5})?$/i;
const PROTOCOL_PATTERN = /^https?$/;

/** The origin the request's headers name; the client chooses the Host, so only ever used through requestOrigin. */
async function claimedOrigin(fallback: string): Promise<string> {
  const list = await headers();
  const host = list.get("x-forwarded-host") ?? list.get("host");
  if (host === null || !HOST_PATTERN.test(host)) return new URL(fallback).origin;
  const forwarded = list.get("x-forwarded-proto")?.split(",")[0]?.trim() ?? "";
  const protocol = PROTOCOL_PATTERN.test(forwarded) ? forwarded : host.startsWith("localhost") ? "http" : "https";
  return `${protocol}://${host}`;
}

/**
 * The origin the request reached, for every link that leaves the
 * app: invitation and reset emails, copy links, the CSV's review links, the candidate's connect
 * command. Only one of our own deployments counts (lib/server/trusted-origin.ts); a forged Host gets
 * APP_BASE_URL (security review, finding 9).
 */
export async function requestOrigin(fallback: string, env: Readonly<Record<string, string | undefined>> = process.env): Promise<string> {
  return pickTrustedOrigin(await claimedOrigin(fallback), fallback, env);
}

/** The same; kept for the callers written against the earlier name. */
export const trustedRequestOrigin = requestOrigin;
