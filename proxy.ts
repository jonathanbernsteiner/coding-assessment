/**
 * The first gate in front of /r: a request without the login cookie never reaches a page or route
 * there, except the login, forgot password, setup and email confirmation pages; a change from another site never does. Only checks that the cookie is there (no store
 * lookup); every page, route and action under /r still checks the login itself.
 */
import { type NextRequest, NextResponse } from "next/server";
import { FORGOT_PASSWORD_PATH, LOGIN_PATH, loginPath, REQUEST_PATH_HEADER, REVIEWER_COOKIE } from "./lib/server/reviewer-auth.ts";
import { SETUP_PATH } from "./lib/team/paths.ts";
/** The confirmation link of a new login email: opened from the new mailbox, maybe logged out. */
import { EMAIL_CHANGE_PATH } from "./lib/team/auth-paths.ts";

const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const READ_METHODS = new Set(["GET", "HEAD"]);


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
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? request.nextUrl.host;
  try {
    return new URL(origin).host !== host;
  } catch {
    return true;
  }
}

function withRequestPath(request: NextRequest): NextResponse {
  const headers = new Headers(request.headers);
  headers.set(REQUEST_PATH_HEADER, `${request.nextUrl.pathname}${request.nextUrl.search}`);
  return NextResponse.next({ request: { headers } });
}

export function proxy(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl;
  if (isCrossSiteWrite(request)) return new NextResponse("Cross-site request refused.", { status: HTTP_FORBIDDEN });
  if (isOpenPath(pathname) || request.cookies.has(REVIEWER_COOKIE)) return withRequestPath(request);
  if (!READ_METHODS.has(request.method)) return new NextResponse("Log in first.", { status: HTTP_UNAUTHORIZED });
  return NextResponse.redirect(new URL(loginPath(`${pathname}${request.nextUrl.search}`), request.url));
}

export const config = { matcher: ["/r", "/r/:path*"] };
