/**
 * In front of every page and route but the static files and /api:
 * - every response gets its Content-Security-Policy with a fresh script nonce, which Next.js reads
 *   from the request's copy and puts on its own scripts (lib/server/security-headers.ts);
 * - the first gate in front of /r: a request without the login cookie never reaches a page or route
 *   there, except the login, forgot password, setup and email confirmation pages; a change from
 *   another site never does. Only checks that the cookie is there (no store lookup); every page,
 *   route and action under /r still checks the login itself.
 */
import { type NextRequest, NextResponse } from "next/server";
import { FORGOT_PASSWORD_PATH, LOGIN_PATH, loginPath, REQUEST_PATH_HEADER, REVIEWER_COOKIE } from "./lib/server/reviewer-auth.ts";
import { SETUP_PATH } from "./lib/team/paths.ts";
/** The confirmation link of a new login email: opened from the new mailbox, maybe logged out. */
import { EMAIL_CHANGE_PATH } from "./lib/team/auth-paths.ts";
import { refusalPage } from "./lib/server/refusal-page.ts";
import { newNonce, policyFor, policyOptionsFromEnv } from "./lib/server/security-headers.ts";

const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const CROSS_SITE_TEXT = "This request came from another site, so it was refused.";
const READ_METHODS = new Set(["GET", "HEAD"]);
const CSP_HEADER = "Content-Security-Policy";
const REVIEWER_AREA = /^\/r(\/|$)/;

export function isOpenPath(pathname: string): boolean {
  return pathname === LOGIN_PATH || pathname === FORGOT_PASSWORD_PATH || pathname.startsWith(`${SETUP_PATH}/`) || pathname.startsWith(`${EMAIL_CHANGE_PATH}/`);
}

/**
 * A change sent from another site's page (cross-site request forgery). The cookie is SameSite=Lax
 * and Next.js checks server actions' Origin itself; this covers the route handlers too. Requests
 * without an Origin header (curl, the CLI) carry no browser cookie by accident and pass on.
 */
export function isCrossSiteWrite(request: Pick<NextRequest, "method" | "headers" | "nextUrl">): boolean {
  if (READ_METHODS.has(request.method)) return false;
  const origin = request.headers.get("origin");
  if (origin === null) return false;
  // The host the browser used: the forwarded one behind Vercel, the Host header in next dev (which may
  // forward under another name, so either counts).
  const hosts = [request.headers.get("x-forwarded-host"), request.headers.get("host"), request.nextUrl.host].filter((host) => host !== null);
  try {
    return !hosts.includes(new URL(origin).host);
  } catch {
    return true;
  }
}

/** The refusal a person sees: a page in the login's look with the way back, not bare text. Scripts get the sentence. */
function crossSiteRefusal(request: NextRequest): NextResponse {
  if (!(request.headers.get("accept") ?? "").includes("text/html")) return new NextResponse(CROSS_SITE_TEXT, { status: HTTP_FORBIDDEN });
  return new NextResponse(refusalPage(), { status: HTTP_FORBIDDEN, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

/**
 * Passes the request on with its policy, which Next.js takes the nonce from; under /r also with the
 * path and query it asked for, so a page that sends it to the login keeps the query too.
 */
function passOn(request: NextRequest, policy: string): NextResponse {
  const headers = new Headers(request.headers);
  headers.set(CSP_HEADER, policy);
  if (REVIEWER_AREA.test(request.nextUrl.pathname)) headers.set(REQUEST_PATH_HEADER, `${request.nextUrl.pathname}${request.nextUrl.search}`);
  return NextResponse.next({ request: { headers } });
}

/** Outside /r only the policy; the candidate pages and their open route check their own posts (Origin, Sec-Fetch-Site). */
function route(request: NextRequest, policy: string): NextResponse {
  const { pathname } = request.nextUrl;
  if (!REVIEWER_AREA.test(pathname)) return passOn(request, policy);
  if (isCrossSiteWrite(request)) return crossSiteRefusal(request);
  if (isOpenPath(pathname) || request.cookies.has(REVIEWER_COOKIE)) return passOn(request, policy);
  if (!READ_METHODS.has(request.method)) return new NextResponse("Log in first.", { status: HTTP_UNAUTHORIZED });
  return NextResponse.redirect(new URL(loginPath(`${pathname}${request.nextUrl.search}`), request.url));
}

export function proxy(request: NextRequest): NextResponse {
  const policy = policyFor(request.nextUrl.pathname, { ...policyOptionsFromEnv(), nonce: newNonce() });
  const response = route(request, policy);
  response.headers.set(CSP_HEADER, policy);
  return response;
}

/**
 * Every path but Next.js's static files, the public folder's files (brand, fonts, the client
 * tarballs) and /api, whose routes answer JSON or media to the app's own scripts and the client.
 */
export const config = {
  matcher: ["/((?!_next/static|_next/image|api/|brand/|fonts/|favicon\\.ico|coding-assessment\\.tgz|coding-challenge\\.tgz).*)"],
};
