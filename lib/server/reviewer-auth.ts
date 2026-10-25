/**
 * The login cookie in front of everything under /r: a team member's session (lib/team/session.ts),
 * or the break-glass login with REVIEWER_PASSWORD while no owner has a password yet
 * (lib/team/break-glass.ts). Pure; the Next.js glue is reviewer-session.ts.
 */
import { SESSION_DAYS } from "../team/policy.ts";

/** The break-glass login's cookie value; tests sign in with it. */
export { breakGlassCookie as sessionToken } from "../team/break-glass.ts";

export const REVIEWER_COOKIE = "reviewer_session";
export const REVIEWER_COOKIE_PATH = "/r";
export const REVIEWER_HOME = "/r";
export { FORGOT_PASSWORD_PATH, LOGIN_PATH } from "../team/auth-paths.ts";
import { LOGIN_PATH } from "../team/auth-paths.ts";
/** The two-factor step of a login: the challenge token, only sent back to the login page, for LOGIN_CODE_MINUTES. */
export const LOGIN_CODE_COOKIE = "reviewer_login_code";
export const LOGIN_CODE_COOKIE_MAX_AGE_SECONDS = 5 * 60;
const SECONDS_PER_DAY = 86_400;
export const REVIEWER_COOKIE_MAX_AGE_SECONDS = SESSION_DAYS * SECONDS_PER_DAY;
/** Login may only send a reviewer on to an admin page (dashboard, a role, a challenge, the submissions list, one review, a settings section), never off the site. */
const NEXT_PATH_PATTERN =
  /^\/r(?:\/[0-9a-f]{24}|\/invites|\/submissions|\/dashboard|\/roles(?:\/[a-z0-9-]{1,60})?|\/challenges(?:\/[a-z0-9-]{1,40})?|\/settings(?:\/(?:team|email|notifications|retention|challenges))?)?$/;

export function safeNextPath(next: unknown): string {
  return typeof next === "string" && NEXT_PATH_PATTERN.test(next) ? next : REVIEWER_HOME;
}

export function loginPath(next: string): string {
  return `${LOGIN_PATH}?next=${encodeURIComponent(safeNextPath(next))}`;
}
