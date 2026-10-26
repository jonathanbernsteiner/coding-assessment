import { loadCapture } from "../../../../lib/capture/load.ts";
import { logError } from "../../../../lib/log.ts";
import { reviewIdSchema } from "../../../../lib/review/identity.ts";
import { appContext } from "../../../../lib/server/app-context.ts";
import { currentReviewer } from "../../../../lib/server/current-reviewer.ts";
import { findInviteByReviewId } from "../../../../lib/server/review-page.ts";
import { ROUTE_TEXT } from "../../../../lib/server/texts.ts";

export const dynamic = "force-dynamic";
/** A live read gives up after 20 s (workspace/capture.ts); the function needs no more than that. */
export const maxDuration = 60;

const HTTP_UNAUTHORIZED = 401;
const HTTP_NOT_FOUND = 404;
const HTTP_SERVER_ERROR = 500;

interface RouteProps {
  readonly params: Promise<{ reviewId: string }>;
}

const json = (status: number, body: unknown) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * One candidate's Live activity as JSON (lib/capture/schema.ts CaptureAnswer): read from the running
 * workspace, or from what the submit stored. Only for a logged in reviewer; the URL carries the review
 * id, never the candidate's link token. The sandbox is reached from the server only.
 */
export async function GET(_request: Request, { params }: RouteProps): Promise<Response> {
  if ((await currentReviewer()) === null) return json(HTTP_UNAUTHORIZED, { error: ROUTE_TEXT.loggedOut });
  const id = reviewIdSchema.safeParse((await params).reviewId);
  if (!id.success) return json(HTTP_NOT_FOUND, { error: ROUTE_TEXT.unknownCandidate });
  try {
    const { deps } = appContext();
    const invite = await findInviteByReviewId(deps, id.data);
    if (invite === null) return json(HTTP_NOT_FOUND, { error: ROUTE_TEXT.unknownCandidate });
    return json(200, await loadCapture(deps, invite));
  } catch (error: unknown) {
    logError("Live activity", error);
    return json(HTTP_SERVER_ERROR, { error: ROUTE_TEXT.captureUnreadable });
  }
}
