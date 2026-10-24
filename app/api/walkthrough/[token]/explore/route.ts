import { inviteTokenSchema } from "../../../../../lib/invite/schema.ts";
import { appContext } from "../../../../../lib/server/app-context.ts";
import { errorResponse, failure, HTTP_NOT_FOUND } from "../../../../../lib/server/walkthrough-response.ts";
import { USER_MESSAGES } from "../../../../../lib/services/errors.ts";
import { startExploreClock } from "../../../../../lib/services/walkthrough.ts";

export const dynamic = "force-dynamic";

interface RouteProps {
  readonly params: Promise<{ token: string }>;
}

/**
 * The record page opened: its explore clock starts here, once. Coming back later continues that
 * clock (or skips it once it is used) instead of a fresh explore minute. Repeats change nothing.
 */
export async function POST(_request: Request, { params }: RouteProps): Promise<Response> {
  const token = inviteTokenSchema.safeParse((await params).token);
  if (!token.success) return failure(HTTP_NOT_FOUND, USER_MESSAGES.invalidLink);
  try {
    const exploreStartedAt = await startExploreClock(appContext().deps, token.data);
    return Response.json({ ok: true, exploreStartedAt }, { headers: { "Cache-Control": "no-store" } });
  } catch (error: unknown) {
    return errorResponse("Explore start", token.data, error);
  }
}
