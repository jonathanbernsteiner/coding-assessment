import { candidateHistory, findAnyByReviewId } from "../../../../../lib/history/query.ts";
import { logError } from "../../../../../lib/log.ts";
import { reviewIdSchema } from "../../../../../lib/review/identity.ts";
import { adminContext } from "../../../../../lib/server/admin-context.ts";
import { currentReviewer } from "../../../../../lib/server/current-reviewer.ts";
import { ROUTE_TEXT } from "../../../../../lib/server/texts.ts";

export const dynamic = "force-dynamic";

const HTTP_UNAUTHORIZED = 401;
const HTTP_NOT_FOUND = 404;
const HTTP_SERVER_ERROR = 500;

interface RouteProps {
  readonly params: Promise<{ reviewId: string }>;
}

const json = (status: number, body: unknown) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** One candidate's history as JSON, oldest first: `{ entries: HistoryEntry[] }` (lib/history/timeline.ts). */
export async function GET(_request: Request, { params }: RouteProps): Promise<Response> {
  if ((await currentReviewer()) === null) return json(HTTP_UNAUTHORIZED, { error: ROUTE_TEXT.loggedOut });
  const id = reviewIdSchema.safeParse((await params).reviewId);
  if (!id.success) return json(HTTP_NOT_FOUND, { error: ROUTE_TEXT.unknownCandidate });
  try {
    const { deps, events } = adminContext();
    const invite = await findAnyByReviewId(deps.invites, id.data);
    if (invite === null) return json(HTTP_NOT_FOUND, { error: ROUTE_TEXT.unknownCandidate });
    return json(200, { entries: await candidateHistory(events, invite.token) });
  } catch (error: unknown) {
    logError("Candidate history", error);
    return json(HTTP_SERVER_ERROR, { error: ROUTE_TEXT.historyUnreadable });
  }
}
