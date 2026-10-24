/**
 * One-time links to set a password: for a new teammate ("setup") and for a reset. Valid 48 hours,
 * used once, and only the newest link of a member works. Setting the password ends the member's
 * other logins and logs them in.
 */
import type { TeamDeps } from "./deps.ts";
import { hashPassword } from "./password.ts";
import { SETUP_PATH } from "./paths.ts";
import { SETUP_LINK_HOURS } from "./policy.ts";
import type { LinkPurpose, TeamMember } from "./schema.ts";
import { startSession } from "./session.ts";
import { hashToken, isSecretToken, newSecretToken } from "./tokens.ts";

const HOUR_MS = 3_600_000;
const SETUP_LINK_MS = SETUP_LINK_HOURS * HOUR_MS;

export interface IssuedLink {
  readonly url: string;
  readonly purpose: LinkPurpose;
  readonly expiresAt: string;
}

export const setupUrl = (origin: string, token: string): string => `${origin}${SETUP_PATH}/${token}`;

export async function issueLink(deps: TeamDeps, member: TeamMember, purpose: LinkPurpose, origin: string): Promise<IssuedLink> {
  const token = newSecretToken();
  const now = deps.now();
  const expiresAt = new Date(now.getTime() + SETUP_LINK_MS).toISOString();
  await deps.store.links.replace({ tokenHash: hashToken(token), memberId: member.id, purpose, createdAt: now.toISOString(), expiresAt, usedAt: null });
  return { url: setupUrl(origin, token), purpose, expiresAt };
}

export interface OpenLink {
  readonly member: TeamMember;
  readonly purpose: LinkPurpose;
}

/** The member a still usable link belongs to; null for a malformed, unknown, used or expired one. */
export async function openLink(deps: TeamDeps, token: string): Promise<OpenLink | null> {
  if (!isSecretToken(token)) return null;
  const link = await deps.store.links.find(hashToken(token));
  if (link === null || link.usedAt !== null || new Date(link.expiresAt) <= deps.now()) return null;
  const member = await deps.store.members.findById(link.memberId);
  return member === null ? null : { member, purpose: link.purpose };
}

export interface CompletedSetup {
  readonly member: TeamMember;
  /** The new login's cookie value. */
  readonly cookie: string;
}

/**
 * Uses the link and sets the password. The link is checked before hashing (hashing costs real
 * memory) and used up atomically after, so two tabs cannot both use it. Null when it no longer works.
 */
export async function completeSetup(deps: TeamDeps, token: string, password: string): Promise<CompletedSetup | null> {
  if ((await openLink(deps, token)) === null) return null;
  const passwordHash = await hashPassword(password, deps.passwordParams);
  const link = await deps.store.links.consume(hashToken(token), deps.now());
  if (link === null) return null;
  await deps.store.sessions.removeAllOf(link.memberId);
  if (!(await deps.store.members.update(link.memberId, { passwordHash, lastLoginAt: deps.now().toISOString() }))) return null;
  const member = await deps.store.members.findById(link.memberId);
  return member === null ? null : { member, cookie: await startSession(deps, member) };
}
