import { randomUUID } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { cache } from "react";
import { z } from "zod";
import { canManageTeam, type Actor } from "../team/schema.ts";
import { actorOf } from "../team/session.ts";
import { LOGIN_CODE_COOKIE, LOGIN_CODE_COOKIE_MAX_AGE_SECONDS, LOGIN_PATH, loginPath, REQUEST_PATH_HEADER, REVIEWER_COOKIE, REVIEWER_COOKIE_MAX_AGE_SECONDS, REVIEWER_COOKIE_PATH } from "./reviewer-auth.ts";
import { SUBMISSIONS_PATH } from "../submissions/params.ts";
import { teamDeps } from "./team-context.ts";

/** Who this request belongs to, looked up once per render. Null without a valid login. */
export const currentActor = cache(async (): Promise<Actor | null> => actorOf(teamDeps(), (await cookies()).get(REVIEWER_COOKIE)?.value));

/** Whether this request carries a valid login (a member's, or break-glass). */
export async function hasReviewerSession(): Promise<boolean> {
  return (await currentActor()) !== null;
}

/** `path` with the query the request carried (proxy.ts), when the request was for that very path. */
async function pathWithQuery(path: string): Promise<string> {
  const requested = (await headers()).get(REQUEST_PATH_HEADER);
  return requested !== null && requested.startsWith(`${path}?`) ? requested : path;
}

/** For reviewer pages: sends anyone without a valid login to the login page, then back to `path` with its query. */
export async function requireReviewer(path: string): Promise<Actor> {
  const actor = await currentActor();
  if (actor === null) redirect(loginPath(await pathWithQuery(path)));
  return actor;
}

/** For owner-only pages: reviewers go back to the submissions list. */
export async function requireOwner(path: string): Promise<Actor> {
  const actor = await requireReviewer(path);
  if (!canManageTeam(actor)) redirect(SUBMISSIONS_PATH);
  return actor;
}

/** For route handlers, which get the request instead of next/headers. */
export async function actorOfRequest(request: NextRequest): Promise<Actor | null> {
  return actorOf(teamDeps(), request.cookies.get(REVIEWER_COOKIE)?.value);
}

/** Secure everywhere but next dev on http://localhost. */
const isSecureCookie = () => process.env.NODE_ENV === "production";

export async function setSessionCookie(value: string): Promise<void> {
  (await cookies()).set(REVIEWER_COOKIE, value, {
    httpOnly: true,
    secure: isSecureCookie(),
    sameSite: "lax",
    path: REVIEWER_COOKIE_PATH,
    maxAge: REVIEWER_COOKIE_MAX_AGE_SECONDS,
  });
}

/** The two-factor step's cookie: only the login page ever gets it back, and only from our own pages. */
export async function setLoginCodeCookie(challenge: string): Promise<void> {
  (await cookies()).set(LOGIN_CODE_COOKIE, challenge, { httpOnly: true, secure: isSecureCookie(), sameSite: "strict", path: LOGIN_PATH, maxAge: LOGIN_CODE_COOKIE_MAX_AGE_SECONDS });
}

export async function loginCodeCookieValue(): Promise<string | undefined> {
  return (await cookies()).get(LOGIN_CODE_COOKIE)?.value;
}

export async function clearLoginCodeCookie(): Promise<void> {
  (await cookies()).delete({ name: LOGIN_CODE_COOKIE, path: LOGIN_PATH });
}

export async function sessionCookieValue(): Promise<string | undefined> {
  return (await cookies()).get(REVIEWER_COOKIE)?.value;
}

export async function clearSessionCookie(): Promise<void> {
  (await cookies()).delete({ name: REVIEWER_COOKIE, path: REVIEWER_COOKIE_PATH });
}

const addressSchema = z.union([z.ipv4(), z.ipv6()]);
/** Vercel's own headers first (it sets them and replaces what a client sends), then the first x-forwarded-for entry. */
const ADDRESS_HEADERS = ["x-vercel-forwarded-for", "x-real-ip", "x-forwarded-for"] as const;

/**
 * The client's address for the rate limits. When no header holds one, a value of this request's own:
 * a shared "unknown" bucket would let one person lock everybody out (security review, finding 8); the
 * limit per account still holds.
 */
export async function clientAddress(): Promise<string> {
  const list = await headers();
  for (const name of ADDRESS_HEADERS) {
    const parsed = addressSchema.safeParse(list.get(name)?.split(",")[0]?.trim());
    if (parsed.success) return parsed.data;
  }
  return `unknown:${randomUUID()}`;
}
