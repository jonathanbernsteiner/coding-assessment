import { inviteTokenSchema } from "../../../../lib/invite/schema.ts";
import { logError } from "../../../../lib/log.ts";
import { appContext } from "../../../../lib/server/app-context.ts";
import { tokenHint } from "../../../../lib/services/common.ts";
import { connectDesktopEditor, USER_MESSAGES, UserFacingError } from "../../../../lib/services/index.ts";
import { registerKeyBodySchema } from "../../../../lib/ssh/public-key.ts";

export const dynamic = "force-dynamic";

const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const HTTP_SERVER_ERROR = 500;

interface RouteProps {
  readonly params: Promise<{ token: string }>;
}

const failure = (status: number, error: string) => Response.json({ ok: false, data: null, error }, { status });

/**
 * The coding-assessment client registers its public key: the workspace accepts it over SSH, and the
 * first connect starts the clock. Answers with what the client writes into the SSH config.
 */
export async function POST(request: Request, { params }: RouteProps): Promise<Response> {
  const token = inviteTokenSchema.safeParse((await params).token);
  if (!token.success) return failure(HTTP_NOT_FOUND, USER_MESSAGES.invalidLink);
  const body = registerKeyBodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return failure(HTTP_BAD_REQUEST, USER_MESSAGES.invalidPublicKey);
  try {
    const data = await connectDesktopEditor(appContext().deps, token.data, body.data.publicKey);
    return Response.json({ ok: true, data, error: null }, { headers: { "cache-control": "no-store" } });
  } catch (error: unknown) {
    if (error instanceof UserFacingError) {
      const status = error.message === USER_MESSAGES.invalidLink ? HTTP_NOT_FOUND : HTTP_CONFLICT;
      return failure(status, error.message);
    }
    logError(`Connect desktop editor for invite ${tokenHint(token.data)}`, error);
    return failure(HTTP_SERVER_ERROR, USER_MESSAGES.unexpected);
  }
}
