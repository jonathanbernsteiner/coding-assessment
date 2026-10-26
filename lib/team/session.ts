/**
 * Logins. A member's cookie holds a random token whose SHA-256 is stored with an expiry, so logging
 * out, a password reset or removing the member ends it at once. The role is read on every request,
 * so a role change applies on the next click. A login lasts 24 hours at most and ends after an hour
 * without a request (NIST SP 800-63B-4 2.2.3, AAL2); while two-factor is required for everyone, a
 * teammate without it has no valid login (lib/team/two-factor-rule.ts).
 */
import { isBreakGlassCookie, isBreakGlassOpen } from "./break-glass.ts";
import type { TeamDeps } from "./deps.ts";
import { SESSION_HOURS, SESSION_IDLE_MINUTES } from "./policy.ts";
import { type Actor, hasPassword, type StoredSession, type TeamMember } from "./schema.ts";
import { hashToken, isSecretToken, newSecretToken } from "./tokens.ts";
import { isTwoFactorRequiredFor } from "./two-factor-rule.ts";

const MINUTE_MS = 60_000;
export const SESSION_MS = SESSION_HOURS * 60 * MINUTE_MS;
export const SESSION_IDLE_MS = SESSION_IDLE_MINUTES * MINUTE_MS;
/** The last request is written at most this often, not on every click. */
const TOUCH_EVERY_MS = 5 * MINUTE_MS;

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

interface FoundSession {
  readonly session: StoredSession;
  readonly member: TeamMember | null;
  /** Whether the member's two-factor is on, when the store read it with the session; undefined when it did not. */
  readonly hasTwoFactor?: boolean;
}

/** The session and its member: one read where the store joins them (two-factor included), two where it cannot. */
async function sessionWithMember(deps: TeamDeps, tokenHash: string): Promise<FoundSession | null> {
  const { sessions, members } = deps.store;
  if (sessions.findWithMember !== undefined) return sessions.findWithMember(tokenHash);
  const session = await sessions.find(tokenHash);
  return session === null ? null : { session, member: await members.findById(session.memberId) };
}

/** Whether the rule asks this member for two-factor they do not have: their login does not count until it is set up. */
async function lacksRequiredTwoFactor(deps: TeamDeps, member: TeamMember, hasTwoFactor: boolean | undefined): Promise<boolean> {
  if (!(await isTwoFactorRequiredFor(deps, member))) return false;
  if (hasTwoFactor !== undefined) return !hasTwoFactor;
  return (await deps.store.twoFactor.find(member.id))?.enabledAt == null;
}

/** The rule's read, started beside the session's instead of after it (the app keeps it 30 s per instance, lib/server/team-context.ts). */
const readRuleAhead = (deps: TeamDeps): Promise<boolean> | null => (deps.secretKey === undefined || deps.rule === undefined ? null : deps.rule.read());

async function memberActor(deps: TeamDeps, token: string): Promise<Actor | null> {
  const tokenHash = hashToken(token);
  const [found] = await Promise.all([sessionWithMember(deps, tokenHash), readRuleAhead(deps)]);
  const now = deps.now();
  if (found === null || new Date(found.session.expiresAt) <= now) return null;
  const lastSeen = new Date(found.session.lastSeenAt ?? found.session.createdAt).getTime();
  if (now.getTime() - lastSeen > SESSION_IDLE_MS) {
    await deps.store.sessions.remove(tokenHash);
    return null;
  }
  const { member } = found;
  if (member === null || !hasPassword(member) || (await lacksRequiredTwoFactor(deps, member, found.hasTwoFactor))) return null;
  if (now.getTime() - lastSeen > TOUCH_EVERY_MS) await deps.store.sessions.touch(tokenHash, now);
  return { kind: "member", member };
}

/** Who the cookie belongs to; null for no cookie, a forged or ended one, or break-glass once an owner exists. */
export async function actorOf(deps: TeamDeps, cookieValue: string | undefined): Promise<Actor | null> {
  if (cookieValue === undefined) return null;
  if (isSecretToken(cookieValue)) return memberActor(deps, cookieValue);
  if (!isBreakGlassCookie(cookieValue, deps.breakGlassPassword, deps.now())) return null;
  return (await isBreakGlassOpen(deps)) ? { kind: "break-glass" } : null;
}

/** Logout. A break-glass cookie has nothing stored; clearing the cookie ends it. */
export async function endSession(deps: TeamDeps, cookieValue: string | undefined): Promise<void> {
  if (cookieValue !== undefined && isSecretToken(cookieValue)) await deps.store.sessions.remove(hashToken(cookieValue));
}
