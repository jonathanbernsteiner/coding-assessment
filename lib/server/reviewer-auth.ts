/**
 * The login cookie in front of everything under /r: a team member's session (lib/team/session.ts),
 * or the break-glass login with REVIEWER_PASSWORD while no owner has a password yet
 * (lib/team/break-glass.ts). Pure; the Next.js glue is reviewer-session.ts.
 */
import { SETTINGS_SECTION_IDS } from "../admin/settings.ts";
import { SESSION_HOURS } from "../team/policy.ts";

/** The break-glass login's cookie value; tests sign in with it. */
export { breakGlassCookie as sessionToken } from "../team/break-glass.ts";

export const REVIEWER_COOKIE = "reviewer_session";
/** Set by proxy.ts on every request under /r (any copy the client sent is replaced): the path with its query, for the way back after the login. */
export const REQUEST_PATH_HEADER = "x-reviewer-path";
export const REVIEWER_COOKIE_PATH = "/r";
export const REVIEWER_HOME = "/r";
/** Where a login without a `next` and the bare /r land: the Dashboard, the sidebar's first item. */
export const REVIEWER_LANDING = "/r/dashboard";
export { FORGOT_PASSWORD_PATH, LOGIN_PATH } from "../team/auth-paths.ts";
import { LOGIN_PATH } from "../team/auth-paths.ts";
/** The two-factor step of a login: the challenge token, only sent back to the login page, for LOGIN_CODE_MINUTES. */
export const LOGIN_CODE_COOKIE = "reviewer_login_code";
/** As long as the longer step (setting two-factor up, 15 minutes); the store's expiry is what counts. */
export const LOGIN_CODE_COOKIE_MAX_AGE_SECONDS = 15 * 60;
const SECONDS_PER_HOUR = 3_600;
export const REVIEWER_COOKIE_MAX_AGE_SECONDS = SESSION_HOURS * SECONDS_PER_HOUR;
/** Settings pages a login may send back to: every section. */
const SETTINGS_PAGES = SETTINGS_SECTION_IDS.join("|");
/**
 * Login may only send a reviewer on to an admin page (dashboard, submissions, one review, a role and
 * its settings, an assessment, a settings section or one email type), never off the site.
 */
const NEXT_PATH_PATTERN = new RegExp(
  `^/r(?:/[0-9a-f]{24}|/submissions|/dashboard|/roles(?:/[a-z0-9-]{1,60}(?:/settings)?)?|/assessments(?:/new|/[a-z0-9-]{1,40})?|/settings(?:/(?:${SETTINGS_PAGES})|/emails/[a-z_]{1,40})?)?$`,
);

/** A review's own routes (the zip download, a clip): after the login, back to that review. */
const REVIEW_SUBPATH = /^(\/r\/[0-9a-f]{24})\/(?:download|media\/[a-z0-9.-]{1,40})$/;

/** The list's filters after a "?": plain query characters only, and not too long. */
const QUERY_PATTERN = /^[A-Za-z0-9_.~%&=+,:-]{1,500}$/;

/** An allowed admin path, with its query kept when the query is plain; anything else is /r. */
export function safeNextPath(next: unknown): string {
  if (typeof next !== "string") return REVIEWER_HOME;
  const queryAt = next.indexOf("?");
  const path = queryAt < 0 ? next : next.slice(0, queryAt);
  const query = queryAt < 0 ? "" : next.slice(queryAt + 1);
  const review = REVIEW_SUBPATH.exec(path)?.[1];
  if (review !== undefined) return review;
  if (!NEXT_PATH_PATTERN.test(path)) return REVIEWER_HOME;
  return query !== "" && QUERY_PATTERN.test(query) ? `${path}?${query}` : path;
}

export function loginPath(next: string): string {
  return `${LOGIN_PATH}?next=${encodeURIComponent(safeNextPath(next))}`;
}
