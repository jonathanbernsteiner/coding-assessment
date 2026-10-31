import { challengePath } from "../../../../lib/challenges/catalog.ts";
import { inviteTokenSchema } from "../../../../lib/invite/schema.ts";
import { logError } from "../../../../lib/log.ts";
import { appContext } from "../../../../lib/server/app-context.ts";
import { currentReviewer } from "../../../../lib/server/current-reviewer.ts";
import { endTestRun } from "../../../../lib/services/test-runs.ts";

export const dynamic = "force-dynamic";

const HTTP_UNAUTHORIZED = 401;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const HTTP_SERVER_ERROR = 500;
const NO_STORE = { "Cache-Control": "no-store" } as const;

interface RouteProps {
  readonly params: Promise<{ token: string }>;
}

const answer = (status: number, body: Readonly<Record<string, unknown>>) => Response.json(body, { status, headers: NO_STORE });

/**
 * A test run's End run on its own candidate page. The session cookie only goes
 * to /r, so the candidate page asks here: GET says whether the viewer may end this run (a logged in
 * team member, an open test run), POST ends it and names the Test runs tab to go back to.
 */
async function openRun(rawToken: string): Promise<{ readonly token: string; readonly challengeId: string } | Response> {
  if ((await currentReviewer()) === null) return answer(HTTP_UNAUTHORIZED, { ok: false });
  const token = inviteTokenSchema.safeParse(rawToken);
  if (!token.success) return answer(HTTP_NOT_FOUND, { ok: false });
  const invite = await appContext().deps.invites.findByToken(token.data);
  if (invite === null || !invite.isTest || invite.withdrawn !== null) return answer(HTTP_NOT_FOUND, { ok: false });
  return { token: token.data, challengeId: invite.challengeId };
}

export async function GET(_request: Request, { params }: RouteProps): Promise<Response> {
  const run = await openRun((await params).token);
  return run instanceof Response ? run : answer(200, { ok: true });
}

export async function POST(_request: Request, { params }: RouteProps): Promise<Response> {
  const run = await openRun((await params).token);
  if (run instanceof Response) return run;
  try {
    const isEnded = await endTestRun(appContext().deps, run.token);
    return isEnded ? answer(200, { ok: true, next: challengePath(run.challengeId, "try-it-out") }) : answer(HTTP_CONFLICT, { ok: false });
  } catch (error: unknown) {
    logError("End test run from its page", error);
    return answer(HTTP_SERVER_ERROR, { ok: false });
  }
}
