/**
 * Break-glass: The cookie holds when it was issued and an HMAC of that under the password, never the
 * password itself; it works 24 hours at most (security review, finding 7) and stops working the moment an
 * owner can log in with a password.
 */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { TeamDeps } from "./deps.ts";
import { hasPassword } from "./schema.ts";

const SESSION_LABEL = "coding-assessment break-glass v2";
/** "<seconds since 1970>.<64 hex>". The fixed v1 cookie of before (no time in it) no longer opens anything. */
const BREAK_GLASS_COOKIE_PATTERN = /^(\d{10})\.[0-9a-f]{64}$/;
const BREAK_GLASS_SECONDS = 24 * 3600;
/** A cookie stamped a little ahead of this server's clock still counts (another server's clock). */
const CLOCK_SKEW_SECONDS = 300;

const secondsOf = (now: Date) => Math.floor(now.getTime() / 1000);
const stamped = (password: string, issued: string) => `${issued}.${createHmac("sha256", password).update(`${SESSION_LABEL}:${issued}`).digest("hex")}`;

export function breakGlassCookie(password: string, now: Date = new Date()): string {
  return stamped(password, String(secondsOf(now)));
}

const digest = (text: string) => createHash("sha256").update(text).digest();

/** Compares fixed-length digests, so the time taken says nothing about the password. */
function sameText(a: string, b: string): boolean {
  return timingSafeEqual(digest(a), digest(b));
}

/** Closed when no password is configured: an unset password must never mean open pages. Expired after 24 hours. */
export function isBreakGlassCookie(cookieValue: string, password: string | undefined, now: Date = new Date()): boolean {
  const issued = BREAK_GLASS_COOKIE_PATTERN.exec(cookieValue)?.[1];
  if (password === undefined || issued === undefined) return false;
  const age = secondsOf(now) - Number(issued);
  return age >= -CLOCK_SKEW_SECONDS && age < BREAK_GLASS_SECONDS && sameText(cookieValue, stamped(password, issued));
}

export function isBreakGlassPassword(given: string, password: string | undefined): boolean {
  return password !== undefined && sameText(given, password);
}

export interface LoginOptions {
  /** REVIEWER_PASSWORD is set and no owner has a password yet. */
  readonly isBreakGlassOpen: boolean;
  /** Someone has a password of their own. */
  readonly hasMemberLogins: boolean;
}

export async function loginOptions(deps: TeamDeps): Promise<LoginOptions> {
  const active = (await deps.store.members.list()).filter(hasPassword);
  const hasOwner = active.some((member) => member.role === "owner");
  return { isBreakGlassOpen: deps.breakGlassPassword !== undefined && !hasOwner, hasMemberLogins: active.length > 0 };
}

export async function isBreakGlassOpen(deps: TeamDeps): Promise<boolean> {
  return (await loginOptions(deps)).isBreakGlassOpen;
}
