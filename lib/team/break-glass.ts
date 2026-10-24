/**
 * Break-glass: until an owner has set a password, the shared REVIEWER_PASSWORD logs in as an owner,
 * so the first owner can be set up and nobody is locked out. The cookie holds an HMAC derived from
 * the password, never the password itself, and stops working the moment an owner has a password.
 */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { TeamDeps } from "./deps.ts";
import { hasPassword } from "./schema.ts";

/** Unchanged from the shared-password days, so a break-glass login survives the deploy. */
const SESSION_LABEL = "coding-assessment reviewer session v1";
const BREAK_GLASS_COOKIE_PATTERN = /^[0-9a-f]{64}$/;

export function breakGlassCookie(password: string): string {
  return createHmac("sha256", password).update(SESSION_LABEL).digest("hex");
}

const digest = (text: string) => createHash("sha256").update(text).digest();

/** Compares fixed-length digests, so the time taken says nothing about the password. */
function sameText(a: string, b: string): boolean {
  return timingSafeEqual(digest(a), digest(b));
}

/** Closed when no password is configured: an unset password must never mean open pages. */
export function isBreakGlassCookie(cookieValue: string, password: string | undefined): boolean {
  return password !== undefined && BREAK_GLASS_COOKIE_PATTERN.test(cookieValue) && sameText(cookieValue, breakGlassCookie(password));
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
