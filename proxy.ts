/**
 * The first gate in front of /r: a request without the login cookie never reaches a page or route
 * there, except the login and setup pages. Only checks that the cookie is there (no store
 * lookup); every page, route and action under /r still checks the login itself.
 */
import { type NextRequest, NextResponse } from "next/server";
import { LOGIN_PATH, loginPath, REVIEWER_COOKIE } from "./lib/server/reviewer-auth.ts";
import { SETUP_PATH } from "./lib/team/paths.ts";

const HTTP_UNAUTHORIZED = 401;
const READ_METHODS = new Set(["GET", "HEAD"]);

export function isOpenPath(pathname: string): boolean {
  return pathname === LOGIN_PATH || pathname.startsWith(`${SETUP_PATH}/`);
}

export function proxy(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl;
  if (isOpenPath(pathname) || request.cookies.has(REVIEWER_COOKIE)) return NextResponse.next();
  if (!READ_METHODS.has(request.method)) return new NextResponse("Log in first.", { status: HTTP_UNAUTHORIZED });
  return NextResponse.redirect(new URL(loginPath(pathname), request.url));
}

export const config = { matcher: ["/r", "/r/:path*"] };
