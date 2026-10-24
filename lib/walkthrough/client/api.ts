/** The record page's calls to the walkthrough routes. Responses are validated, never trusted. */
import { z } from "zod";
import type { ChunkParams, WalkthroughEvent, WalkthroughProgress } from "../schema.ts";
import { PermanentSendError } from "./send-queue.ts";

/** A hung connection must turn into a retry, not wait forever. */
const EVENT_TIMEOUT_MS = 20_000;
const CHUNK_TIMEOUT_MS = 60_000;
const HTTP_CLIENT_ERROR = 400;
const HTTP_SERVER_ERROR = 500;
/**
 * Browsers let a request outlive its page (keepalive) only up to 64 KiB of body in flight. Chunks
 * that fit go up that way, so a chunk flushed as the page unloads still arrives.
 */
export const KEEPALIVE_MAX_BYTES = 60 * 1024;
/** Client errors that are worth retrying: request timeout and rate limit. */
const RETRYABLE_CLIENT_ERRORS: ReadonlySet<number> = new Set([408, 429]);

const progressSchema = z.object({
  status: z.enum(["not_started", "recording", "submitted"]),
  take: z.number().int().positive().nullable(),
  nextIndex: z.number().int().nonnegative(),
});
const progressResponseSchema = z.object({ ok: z.literal(true), progress: progressSchema });
const exploreResponseSchema = z.object({ ok: z.literal(true), exploreStartedAt: z.iso.datetime() });
const errorResponseSchema = z.object({ ok: z.literal(false), error: z.string() });

export function walkthroughApiPath(token: string): string {
  return `/api/walkthrough/${token}`;
}

function isPermanent(status: number): boolean {
  return status >= HTTP_CLIENT_ERROR && status < HTTP_SERVER_ERROR && !RETRYABLE_CLIENT_ERRORS.has(status);
}

/** Network errors and 5xx throw a plain Error (retry); other 4xx a PermanentSendError (stop). */
async function request(url: string, init: RequestInit, timeoutMs: number): Promise<unknown> {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  const body: unknown = await response.json().catch(() => null);
  if (response.ok) return body;
  const message = errorResponseSchema.safeParse(body).data?.error ?? `The server answered ${response.status}`;
  throw isPermanent(response.status) ? new PermanentSendError(message) : new Error(message);
}

export async function postWalkthroughEvent(token: string, event: WalkthroughEvent): Promise<WalkthroughProgress> {
  const body = await request(
    walkthroughApiPath(token),
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(event) },
    EVENT_TIMEOUT_MS,
  );
  const parsed = progressResponseSchema.safeParse(body);
  if (!parsed.success) throw new Error("The server sent an unexpected answer");
  return parsed.data.progress;
}

/**
 * Starts the record page's explore clock on the server (once; repeats change nothing). Resolves to
 * when it started. Keepalive: a candidate who leaves right away still has the clock started.
 */
export async function postExploreStart(token: string): Promise<string> {
  const body = await request(`${walkthroughApiPath(token)}/explore`, { method: "POST", keepalive: true }, EVENT_TIMEOUT_MS);
  const parsed = exploreResponseSchema.safeParse(body);
  if (!parsed.success) throw new Error("The server sent an unexpected answer");
  return parsed.data.exploreStartedAt;
}

export async function uploadChunk(token: string, chunk: ChunkParams, blob: Blob): Promise<void> {
  const query = new URLSearchParams({ take: String(chunk.take), track: chunk.track, seq: String(chunk.seq) });
  await request(
    `${walkthroughApiPath(token)}/chunks?${query.toString()}`,
    { method: "POST", headers: { "content-type": blob.type || "application/octet-stream" }, body: blob, keepalive: blob.size <= KEEPALIVE_MAX_BYTES },
    CHUNK_TIMEOUT_MS,
  );
}
