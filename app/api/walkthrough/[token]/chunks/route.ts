import { inviteTokenSchema } from "../../../../../lib/invite/schema.ts";
import { appContext } from "../../../../../lib/server/app-context.ts";
import { BodyTooLargeError, readBodyWithLimit } from "../../../../../lib/server/read-body.ts";
import {
  errorResponse,
  failure,
  HTTP_BAD_REQUEST,
  HTTP_NOT_FOUND,
  HTTP_TOO_LARGE,
} from "../../../../../lib/server/walkthrough-response.ts";
import { USER_MESSAGES } from "../../../../../lib/services/errors.ts";
import { MAX_CHUNK_BYTES, storeRecordingChunk } from "../../../../../lib/services/walkthrough.ts";
import { chunkParamsSchema } from "../../../../../lib/walkthrough/schema.ts";

export const dynamic = "force-dynamic";

interface RouteProps {
  readonly params: Promise<{ token: string }>;
}

/** One piece of a recording: ?take=<n>&track=screen|camera&seq=<n>, the video bytes as the body. */
export async function POST(request: Request, { params }: RouteProps): Promise<Response> {
  const token = inviteTokenSchema.safeParse((await params).token);
  if (!token.success) return failure(HTTP_NOT_FOUND, USER_MESSAGES.invalidLink);
  const chunk = chunkParamsSchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!chunk.success) return failure(HTTP_BAD_REQUEST, USER_MESSAGES.walkthroughOutOfSync);
  try {
    const content = await readBodyWithLimit(request, MAX_CHUNK_BYTES);
    const stored = await storeRecordingChunk(appContext().deps, token.data, chunk.data, content);
    return Response.json({ ok: true, chunk: stored });
  } catch (error: unknown) {
    if (error instanceof BodyTooLargeError) return failure(HTTP_TOO_LARGE, USER_MESSAGES.walkthroughOutOfSync);
    return errorResponse("Store walkthrough chunk", token.data, error);
  }
}
