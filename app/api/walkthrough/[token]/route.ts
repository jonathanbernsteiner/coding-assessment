import { inviteTokenSchema } from "../../../../lib/invite/schema.ts";
import { appContext } from "../../../../lib/server/app-context.ts";
import { closeIdeAfterResponse } from "../../../../lib/server/ide-close.ts";
import { transcribeAfterResponse } from "../../../../lib/server/transcription-trigger.ts";
import { errorResponse, failure, HTTP_BAD_REQUEST, HTTP_NOT_FOUND } from "../../../../lib/server/walkthrough-response.ts";
import { USER_MESSAGES } from "../../../../lib/services/errors.ts";
import { recordWalkthroughEvent } from "../../../../lib/services/walkthrough.ts";
import { walkthroughEventSchema } from "../../../../lib/walkthrough/schema.ts";

export const dynamic = "force-dynamic";
/**
 * Cutting (in a media sandbox) and transcribing the answers runs after the response to the last
 * event, inside this function's time; the transcription cron retries whatever it does not finish.
 */
export const maxDuration = 800;

interface RouteProps {
  readonly params: Promise<{ token: string }>;
}

/**
 * One event of the record page: start a take, a question shown, answered or ended, or complete.
 * The walkthrough's "complete" starts cutting and transcribing the answers in the background
 * and stops the walkthrough IDE.
 */
export async function POST(request: Request, { params }: RouteProps): Promise<Response> {
  const token = inviteTokenSchema.safeParse((await params).token);
  if (!token.success) return failure(HTTP_NOT_FOUND, USER_MESSAGES.invalidLink);
  const event = walkthroughEventSchema.safeParse(await request.json().catch(() => null));
  if (!event.success) return failure(HTTP_BAD_REQUEST, USER_MESSAGES.walkthroughOutOfSync);
  try {
    const progress = await recordWalkthroughEvent(appContext().deps, token.data, event.data);
    if (event.data.type === "complete" && progress.status === "submitted") {
      transcribeAfterResponse(token.data);
      closeIdeAfterResponse(token.data);
    }
    return Response.json({ ok: true, progress });
  } catch (error: unknown) {
    return errorResponse(`Walkthrough ${event.data.type}`, token.data, error);
  }
}
