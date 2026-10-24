/**
 * Logins. A member's cookie holds a random token whose SHA-256 is stored with an expiry, so logging
 * out, a password reset or removing the member ends it at once. The role is read on every request,
 * so a role change applies on the next click.
 */
import { isBreakGlassCookie, isBreakGlassOpen } from "./break-glass.ts";
import type { TeamDeps } from "./deps.ts";
import { SESSION_DAYS } from "./policy.ts";
import { type Actor, hasPassword, type TeamMember } from "./schema.ts";
import { hashToken, isSecretToken, newSecretToken } from "./tokens.ts";

const DAY_MS = 86_400_000;
export const SESSION_MS = SESSION_DAYS * DAY_MS;

/** Starts a login for the member and returns the cookie value. Drops expired logins of everyone on the way. */
export async function startSession(deps: TeamDeps, member: TeamMember): Promise<string> {
  const token = newSecretToken();
  const now = deps.now();
  await deps.store.sessions.removeExpired(now);
  await deps.store.sessions.insert({
    tokenHash: hashToken(token),
    memberId: member.id,
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + SESSION_MS).toISOString(),
  });
  return token;
}

async function memberActor(deps: TeamDeps, token: string): Promise<Actor | null> {
  const session = await deps.store.sessions.find(hashToken(token));
  if (session === null || new Date(session.expiresAt) <= deps.now()) return null;
  const member = await deps.store.members.findById(session.memberId);
  return member === null || !hasPassword(member) ? null : { kind: "member", member };
}

/** Who the cookie belongs to; null for no cookie, a forged or ended one, or break-glass once an owner exists. */
export async function actorOf(deps: TeamDeps, cookieValue: string | undefined): Promise<Actor | null> {
  if (cookieValue === undefined) return null;
  if (isSecretToken(cookieValue)) return memberActor(deps, cookieValue);
  if (!isBreakGlassCookie(cookieValue, deps.breakGlassPassword)) return null;
  return (await isBreakGlassOpen(deps)) ? { kind: "break-glass" } : null;
}

/** Logout. A break-glass cookie has nothing stored; clearing the cookie ends it. */
export async function endSession(deps: TeamDeps, cookieValue: string | undefined): Promise<void> {
  if (cookieValue !== undefined && isSecretToken(cookieValue)) await deps.store.sessions.remove(hashToken(cookieValue));
}
