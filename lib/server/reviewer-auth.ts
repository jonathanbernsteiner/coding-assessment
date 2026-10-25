/**
 * The login cookie in front of everything under /r: a team member's session (lib/team/session.ts),
 * or the break-glass login with REVIEWER_PASSWORD while no owner has a password yet
 * (lib/team/break-glass.ts). Pure; the Next.js glue is reviewer-session.ts.
 */
import { SETTINGS_SECTION_IDS } from "../admin/settings.ts";
import { SESSION_DAYS } from "../team/policy.ts";

/** The break-glass login's cookie value; tests sign in with it. */
export { breakGlassCookie as sessionToken } from "../team/break-glass.ts";

export const REVIEWER_COOKIE = "reviewer_session";
export const REVIEWER_COOKIE_PATH = "/r";
export const REVIEWER_HOME = "/r";
export const REVIEWER_LANDING = "/r/dashboard";
export { FORGOT_PASSWORD_PATH, LOGIN_PATH } from "../team/auth-paths.ts";
import { LOGIN_PATH } from "../team/auth-paths.ts";
/** The two-factor step of a login: the challenge token, only sent back to the login page, for LOGIN_CODE_MINUTES. */
export const LOGIN_CODE_COOKIE = "reviewer_login_code";
export const LOGIN_CODE_COOKIE_MAX_AGE_SECONDS = 5 * 60;
const SECONDS_PER_DAY = 86_400;
export const REVIEWER_COOKIE_MAX_AGE_SECONDS = SESSION_DAYS * SECONDS_PER_DAY;
/** Settings pages a login may send back to: every section, plus the old addresses that still redirect. */
const SETTINGS_PAGES = [...SETTINGS_SECTION_IDS, "email", "retention", "challenges"].join("|");
/**
 * Login may only send a reviewer on to an admin page (dashboard, submissions, one review, a role and
 * its settings, an assessment, a settings section or one email type), never off the site.
 */
const NEXT_PATH_PATTERN = new RegExp(
  `^/r(?:/[0-9a-f]{24}|/invites|/submissions|/dashboard|/roles(?:/[a-z0-9-]{1,60}(?:/settings)?)?|/(?:assessments|challenges)(?:/new|/[a-z0-9-]{1,40})?|/settings(?:/(?:${SETTINGS_PAGES})|/emails/[a-z_]{1,40})?)?$`,
);

const REVIEW_SUBPATH = /^(\/r\/[0-9a-f]{24})\/(?:download|media\/[a-z0-9.-]{1,40})$/;

export function safeNextPath(next: unknown): string {
  if (typeof next !== "string") return REVIEWER_HOME;
  const review = REVIEW_SUBPATH.exec(next)?.[1];
  if (review !== undefined) return review;
  return NEXT_PATH_PATTERN.test(next) ? next : REVIEWER_HOME;
}

export function loginPath(next: string): string {
  return `${LOGIN_PATH}?next=${encodeURIComponent(safeNextPath(next))}`;
}
