import { headers } from "next/headers";

const HOST_PATTERN = /^[a-z0-9.-]+(:\d{1,5})?$/i;
const PROTOCOL_PATTERN = /^https?$/;

/**
 * The origin the candidate reached this page on (Production, a Preview, localhost), so the connect
 * command points at the same app. Falls back to APP_BASE_URL when the headers look wrong.
 */
export async function requestOrigin(fallback: string): Promise<string> {
  const list = await headers();
  const host = list.get("x-forwarded-host") ?? list.get("host");
  if (host === null || !HOST_PATTERN.test(host)) return new URL(fallback).origin;
  const forwarded = list.get("x-forwarded-proto")?.split(",")[0]?.trim() ?? "";
  const protocol = PROTOCOL_PATTERN.test(forwarded) ? forwarded : host.startsWith("localhost") ? "http" : "https";
  return `${protocol}://${host}`;
}
