import type { NextRequest } from "next/server";
import { logError } from "../../../../../lib/log.ts";
import { reviewIdSchema } from "../../../../../lib/review/identity.ts";
import { parseRange } from "../../../../../lib/server/byte-range.ts";
import { findInviteByReviewId, reviewerStores } from "../../../../../lib/server/review-page.ts";
import { actorOfRequest } from "../../../../../lib/server/reviewer-session.ts";
import { type ByteRange, PLAYABLE_NAME_PATTERN } from "../../../../../lib/storage/media-store.ts";
import { ROUTE_TEXT } from "../../../../../lib/server/texts.ts";

export const dynamic = "force-dynamic";

const HTTP_PARTIAL = 206;
/**
 * The most one answer sends; the player asks for the next piece. Under Vercel's 4.5 MB function
 * response limit, so the bytes always come through this route: a signed Storage URL would carry the
 * object's path, which holds the candidate's own link token, to the reviewer's browser.
 */
export const MAX_CLIP_RESPONSE_BYTES = 4 * 1024 * 1024;
const HTTP_UNAUTHORIZED = 401;
const HTTP_NOT_FOUND = 404;
const HTTP_RANGE_NOT_SATISFIABLE = 416;
const HTTP_SERVER_ERROR = 500;
const VIDEO_HEADERS = { "Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Cache-Control": "no-store" };

interface RouteProps {
  readonly params: Promise<{ reviewId: string; name: string }>;
}

const text = (status: number, body: string) => new Response(body, { status, headers: { "Content-Type": "text/plain" } });

/** The stored key of a clip, only if the candidate's transcript record lists it. */
async function clipKey(reviewId: string, name: string): Promise<string | null> {
  const stores = reviewerStores();
  const invite = await findInviteByReviewId(stores, reviewId);
  if (invite === null) return null;
  const key = `${invite.token}/${name}`;
  const record = await stores.transcripts.get(invite.token);
  const listed = record?.questions.some(({ clips }) => clips.screen?.key === key || clips.camera?.key === key) ?? false;
  return listed ? key : null;
}

/** The bytes asked for, at most MAX_CLIP_RESPONSE_BYTES of them; a small file without a Range header goes whole. */
export function servedRange(requested: ByteRange | null, size: number): { readonly range: ByteRange; readonly isPartial: boolean } {
  if (requested === null && size <= MAX_CLIP_RESPONSE_BYTES) return { range: { start: 0, end: size - 1 }, isPartial: false };
  const { start, end } = requested ?? { start: 0, end: size - 1 };
  return { range: { start, end: Math.min(end, start + MAX_CLIP_RESPONSE_BYTES - 1) }, isPartial: true };
}

/** The clip's bytes through this route, with ranges so the player can seek; hosted and local alike. */
async function serveClip(request: NextRequest, key: string): Promise<Response> {
  const { media } = reviewerStores();
  const size = await media.size(key);
  if (size === null || size === 0) return text(HTTP_NOT_FOUND, ROUTE_TEXT.clipNotStored);
  const requested = parseRange(request.headers.get("range"), size);
  if (requested === "unsatisfiable") {
    return new Response(null, { status: HTTP_RANGE_NOT_SATISFIABLE, headers: { "Content-Range": `bytes */${size}` } });
  }
  const { range, isPartial } = servedRange(requested, size);
  const body = await media.stream(key, range);
  if (body === null) return text(HTTP_NOT_FOUND, ROUTE_TEXT.clipNotStored);
  const headers = { ...VIDEO_HEADERS, "Content-Length": String(range.end - range.start + 1) };
  if (!isPartial) return new Response(body, { headers });
  return new Response(body, { status: HTTP_PARTIAL, headers: { ...headers, "Content-Range": `bytes ${range.start}-${range.end}/${size}` } });
}

/** One answer's screen or camera clip, with byte ranges so the player can seek. Reviewers only. */
export async function GET(request: NextRequest, { params }: RouteProps): Promise<Response> {
  if ((await actorOfRequest(request)) === null) {
    return text(HTTP_UNAUTHORIZED, ROUTE_TEXT.loggedOut);
  }
  const { reviewId, name } = await params;
  const id = reviewIdSchema.safeParse(reviewId);
  if (!id.success || !PLAYABLE_NAME_PATTERN.test(name)) return text(HTTP_NOT_FOUND, ROUTE_TEXT.notFound);
  try {
    const key = await clipKey(id.data, name);
    if (key === null) return text(HTTP_NOT_FOUND, ROUTE_TEXT.clipNotStored);
    return await serveClip(request, key);
  } catch (error: unknown) {
    logError(`Serve clip ${name} of review ${id.data}`, error);
    return text(HTTP_SERVER_ERROR, ROUTE_TEXT.clipUnreadable);
  }
}
