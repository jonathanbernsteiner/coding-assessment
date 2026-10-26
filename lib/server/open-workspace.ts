/**
 * "Open workspace" in the browser (app/c/[token]/open). Starting the clock is a POST, the button on
 * the assessment page: a link scanner, a mail preview or a prefetch that GETs the link only finds a
 * page with that button. After the POST the tab lands back on the GET, which opens the editor by a
 * meta refresh rather than a redirect, since the page's form-action 'self' would block a form's
 * redirect to the sandbox. The workspace URL only appears once the clock runs, so it cannot be
 * skipped. Anything off (no workspace, time up, an error) leads back to the assessment page, which
 * explains it.
 */
import { candidatePath, editorPath, OPEN_INTO_EDITOR } from "../assessment.ts";
import { hasStatus, type Invite } from "../invite/schema.ts";
import { logError } from "../log.ts";
import { tokenHint } from "../services/common.ts";
import type { Deps } from "../services/deps.ts";
import { enterWorkspace, syncInvite } from "../services/index.ts";
import { escapeHtml } from "../mail/html.ts";

const HTTP_SEE_OTHER = 303;
const HTTP_FORBIDDEN = 403;
const NO_STORE = { "cache-control": "no-store" } as const;

const TEXT = {
  startTitle: "Open workspace",
  startHeading: "Open your workspace",
  startLine: "Opening the workspace starts your timer.",
  startButton: "Open workspace",
  back: "Back to the assessment",
  openingTitle: "Opening your workspace",
  openingLine: "Opening your workspace…",
  openingLink: "Open it here",
  forbidden: "Cross-site request refused.",
} as const;

const STYLE = `body{font-family:system-ui,-apple-system,sans-serif;margin:0;min-height:100vh;display:grid;place-items:center;background:#fafafa;color:#111}
main{max-width:420px;padding:32px;display:grid;gap:16px;text-align:center}
button{font:inherit;font-weight:600;padding:10px 18px;border-radius:8px;border:0;background:#111;color:#fff;cursor:pointer}
a{color:inherit}p{margin:0}h1{margin:0;font-size:1.4rem}`;

export const redirectTo = (url: string | URL) => new Response(null, { status: HTTP_SEE_OTHER, headers: { location: url.toString(), ...NO_STORE } });

function htmlPage(title: string, head: string, body: string): Response {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>${escapeHtml(title)}</title>${head}<style>${STYLE}</style></head><body><main>${body}</main></body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", ...NO_STORE } });
}

/** The page a GET finds before the clock runs: the button posts back to this same URL. */
function startPage(back: URL): Response {
  return htmlPage(
    TEXT.startTitle,
    "",
    `<h1>${TEXT.startHeading}</h1><p>${TEXT.startLine}</p><form method="post"><button type="submit">${TEXT.startButton}</button></form><p><a href="${escapeHtml(back.pathname)}">${TEXT.back}</a></p>`,
  );
}

/** Once the clock runs: straight on to the browser editor. */
function openingPage(workspaceUrl: string): Response {
  const url = escapeHtml(workspaceUrl);
  return htmlPage(TEXT.openingTitle, `<meta http-equiv="refresh" content="0;url=${url}">`, `<p>${TEXT.openingLine}</p><p><a href="${url}">${TEXT.openingLink}</a></p>`);
}

/** The browser editor's URL once the candidate entered; null before that or when anything is off. */
const enteredUrl = (invite: Invite): string | null => (hasStatus(invite, "active") && invite.state.startedAt !== null ? (invite.state.workspace?.url ?? null) : null);
const isWaitingForEntry = (invite: Invite) => hasStatus(invite, "active") && invite.state.startedAt === null && invite.state.workspace !== null;

/** What a browser says about who sent the request; another site's page is refused. */
const OTHER_SITE_FETCH = new Set(["cross-site", "same-site"]);

/**
 * A POST from another site's page: Sec-Fetch-Site says so, or the Origin names another host. Our own
 * form sends `Origin: null` (the app's Referrer-Policy is no-referrer), and requests without either
 * header (curl, the harness) pass on: the link's token is what guards the clock.
 */
function isCrossSite(request: Request): boolean {
  if (OTHER_SITE_FETCH.has(request.headers.get("sec-fetch-site") ?? "")) return true;
  const origin = request.headers.get("origin");
  if (origin === null || !URL.canParse(origin)) return false;
  return new URL(origin).host !== new URL(request.url).host;
}

/** GET of a parsed link token: never changes the clock. The editor once it runs, the start button while it waits, else back. */
export async function openWorkspacePage(deps: Deps, token: string, request: Request): Promise<Response> {
  const back = new URL(candidatePath(token), request.url);
  try {
    const invite = await syncInvite(deps, token);
    if (invite === null) return redirectTo(back);
    const url = enteredUrl(invite);
    if (url !== null) return openingPage(url);
    return isWaitingForEntry(invite) ? startPage(back) : redirectTo(back);
  } catch (error: unknown) {
    logError(`Open workspace page for invite ${tokenHint(token)}`, error);
    return redirectTo(back);
  }
}

/**
 * POST with a parsed link token: the first one starts the clock; then the tab goes to the GET, which
 * opens the editor. From the assessment page's button (`?into=editor`) the tab goes to the app's
 * editor page instead (/c/<token>/editor), a same-site GET that shows VS Code and, once the
 * assessment is submitted, says so.
 */
export async function openWorkspaceSubmit(deps: Deps, token: string, request: Request): Promise<Response> {
  if (isCrossSite(request)) return new Response(TEXT.forbidden, { status: HTTP_FORBIDDEN, headers: NO_STORE });
  const back = new URL(candidatePath(token), request.url);
  const isIntoEditor = new URL(request.url).searchParams.get("into") === OPEN_INTO_EDITOR;
  try {
    if ((await syncInvite(deps, token)) === null) return redirectTo(back);
    const invite = await enterWorkspace(deps, token);
    if (enteredUrl(invite) === null) return redirectTo(back);
    return redirectTo(new URL(isIntoEditor ? editorPath(token) : `${candidatePath(token)}/open`, request.url));
  } catch (error: unknown) {
    logError(`Open workspace for invite ${tokenHint(token)}`, error);
    return redirectTo(back);
  }
}
