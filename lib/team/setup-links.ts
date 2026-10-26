/**
 * One-time links to set a password: for a new teammate ("setup") and for a reset. Valid 48 hours
 * (2 when asked for on the login page), used once, and only the newest link of a member works.
 * Setting the password ends every login of the member, then logs them in (with two-factor on,
 * only after the code).
 */
import type { TeamDeps } from "./deps.ts";
import { hashPassword } from "./password.ts";
import { weakPasswordProblem } from "./password-strength.ts";
import { TeamError } from "./errors.ts";
import { SETUP_PATH } from "./paths.ts";
import { SETUP_LINK_HOURS } from "./policy.ts";
import type { LinkPurpose, TeamMember } from "./schema.ts";
import { secondStepOf, startLoginChallenge } from "./login.ts";
import { startSession } from "./session.ts";
import { hashToken, isSecretToken, newSecretToken } from "./tokens.ts";
import { endLogins } from "./two-factor.ts";
import { notifyMember } from "./security-notice.ts";

const HOUR_MS = 3_600_000;
const SETUP_LINK_MS = SETUP_LINK_HOURS * HOUR_MS;

export interface IssuedLink {
  readonly url: string;
  readonly purpose: LinkPurpose;
  readonly expiresAt: string;
}

export const setupUrl = (origin: string, token: string): string => `${origin}${SETUP_PATH}/${token}`;

/** `lifetimeMs`: SETUP_LINK_HOURS for the links an owner hands out; shorter for one asked for on the login page. */
export async function issueLink(deps: TeamDeps, member: TeamMember, purpose: LinkPurpose, origin: string, lifetimeMs: number = SETUP_LINK_MS): Promise<IssuedLink> {
  const token = newSecretToken();
  const now = deps.now();
  const expiresAt = new Date(now.getTime() + lifetimeMs).toISOString();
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
  /**
   * session: the new login's cookie value. code: two-factor is on, so a reset link alone never
   * logs anyone in; the challenge token opens the code step of the login.
   */
  readonly login: { readonly kind: "session"; readonly cookie: string } | { readonly kind: "code"; readonly challenge: string };
}

/**
 * Uses the link and sets the password. The link is checked before hashing (hashing costs real
 * memory) and used up atomically after, so two tabs cannot both use it. Every login of the member
 * ends, the half done ones too. Null when the link no longer works; a TeamError for a password
 * that is too easy to guess (lib/team/password-strength.ts), with the link still unused.
 */
export async function completeSetup(deps: TeamDeps, token: string, password: string): Promise<CompletedSetup | null> {
  const open = await openLink(deps, token);
  if (open === null) return null;
  const weak = weakPasswordProblem(password, open.member);
  if (weak !== null) throw new TeamError(weak);
  const passwordHash = await hashPassword(password, deps.passwordParams);
  const link = await deps.store.links.consume(hashToken(token), deps.now());
  if (link === null) return null;
  await endLogins(deps, link.memberId);
  if (!(await deps.store.members.update(link.memberId, { passwordHash }))) return null;
  const member = await deps.store.members.findById(link.memberId);
  if (member === null) return null;
  if (link.purpose === "reset") await notifyMember(deps, member, "password-changed");
  // Two-factor on, or required and not set up yet: the link alone logs nobody in; the login's second step follows.
  const step = await secondStepOf(deps, member);
  if (step !== null) return { member, login: { kind: "code", challenge: await startLoginChallenge(deps, member, step) } };
  const lastLoginAt = deps.now().toISOString();
  await deps.store.members.update(member.id, { lastLoginAt });
  return { member: { ...member, lastLoginAt }, login: { kind: "session", cookie: await startSession(deps, member) } };
}
