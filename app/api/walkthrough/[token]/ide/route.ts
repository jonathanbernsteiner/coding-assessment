import { inviteTokenSchema } from "../../../../../lib/invite/schema.ts";
import { appContext } from "../../../../../lib/server/app-context.ts";
import { errorResponse, failure, HTTP_NOT_FOUND } from "../../../../../lib/server/walkthrough-response.ts";
import { USER_MESSAGES } from "../../../../../lib/services/errors.ts";
import { openWalkthroughIde } from "../../../../../lib/services/walkthrough-ide.ts";
import { createSandboxIdeGateway } from "../../../../../lib/walkthrough-ide-gateway.ts";

export const dynamic = "force-dynamic";
/** Booting the IDE from the snapshot, restoring the repo and starting the editor takes seconds, not minutes. */
export const maxDuration = 120;

interface RouteProps {
  readonly params: Promise<{ token: string }>;
}

/**
 * The record page's browser IDE (the intro page asks once ahead to warm it up): its link once it
 * runs, "starting" while another request starts it, or "unavailable" without a stored repo.
 */
export async function POST(_request: Request, { params }: RouteProps): Promise<Response> {
  const token = inviteTokenSchema.safeParse((await params).token);
  if (!token.success) return failure(HTTP_NOT_FOUND, USER_MESSAGES.invalidLink);
  const { deps, config } = appContext();
  try {
    const ide = await openWalkthroughIde(deps, createSandboxIdeGateway({ snapshotIds: config.snapshotIds }), token.data);
    return Response.json({ ok: true, ide }, { headers: { "Cache-Control": "no-store" } });
  } catch (error: unknown) {
    return errorResponse("Walkthrough IDE", token.data, error);
  }
}
