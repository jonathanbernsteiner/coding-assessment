/**
 * One shared reviewer password (REVIEWER_PASSWORD) guards everything under /r. The browser keeps
 * an httpOnly cookie holding an HMAC derived from the password, never the password itself, so
 * changing the password signs every reviewer out. Pure; the Next.js glue is reviewer-session.ts.
 */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const REVIEWER_COOKIE = "reviewer_session";
export const REVIEWER_COOKIE_PATH = "/r";
export const REVIEWER_SESSION_DAYS = 7;
export const REVIEWER_HOME = "/r";
export const LOGIN_PATH = "/r/login";
const SECONDS_PER_DAY = 86_400;
export const REVIEWER_COOKIE_MAX_AGE_SECONDS = REVIEWER_SESSION_DAYS * SECONDS_PER_DAY;
const SESSION_LABEL = "coding-assessment reviewer session v1";
/** Login may only send a reviewer on to an admin page (dashboard, a role, the submissions list, one review), never off the site. */
const NEXT_PATH_PATTERN = /^\/r(?:\/[0-9a-f]{24}|\/invites|\/dashboard|\/roles(?:\/[a-z0-9-]{1,60})?)?$/;

export function sessionToken(password: string): string {
  return createHmac("sha256", password).update(SESSION_LABEL).digest("hex");
}

const digest = (text: string) => createHash("sha256").update(text).digest();

/** Compares fixed-length digests, so the time taken says nothing about the password. */
function sameText(a: string, b: string): boolean {
  return timingSafeEqual(digest(a), digest(b));
}

/** Closed when no password is configured: an unset password must never mean open pages. */
export function isReviewerSession(cookieValue: string | undefined, password: string | undefined): boolean {
  if (password === undefined || cookieValue === undefined) return false;
  return sameText(cookieValue, sessionToken(password));
}

export function isCorrectPassword(given: string, password: string | undefined): boolean {
  return password !== undefined && sameText(given, password);
}

export function safeNextPath(next: unknown): string {
  return typeof next === "string" && NEXT_PATH_PATTERN.test(next) ? next : REVIEWER_HOME;
}

export function loginPath(next: string): string {
  return `${LOGIN_PATH}?next=${encodeURIComponent(safeNextPath(next))}`;
}
