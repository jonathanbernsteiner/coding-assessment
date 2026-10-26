import { inviteTokenSchema } from "../../../../lib/invite/schema.ts";
import { appContext } from "../../../../lib/server/app-context.ts";
import { openWorkspacePage, openWorkspaceSubmit, redirectTo } from "../../../../lib/server/open-workspace.ts";

export const dynamic = "force-dynamic";

interface RouteProps {
  readonly params: Promise<{ token: string }>;
}

type Handler = typeof openWorkspacePage;

/** A malformed link goes home before anything else runs. */
async function withToken(request: Request, { params }: RouteProps, handle: Handler): Promise<Response> {
  const token = inviteTokenSchema.safeParse((await params).token);
  if (!token.success) return redirectTo(new URL("/", request.url));
  return handle(appContext().deps, token.data, request);
}

/** A page with the Open workspace button, or the editor once the clock runs; never starts the clock (lib/server/open-workspace.ts). */
export function GET(request: Request, props: RouteProps): Promise<Response> {
  return withToken(request, props, openWorkspacePage);
}

/** "Open workspace": the first one starts the clock, then the tab opens the browser editor. */
export function POST(request: Request, props: RouteProps): Promise<Response> {
  return withToken(request, props, openWorkspaceSubmit);
}
