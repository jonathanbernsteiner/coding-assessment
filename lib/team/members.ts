/**
 * The Team page's changes. Owners add teammates, change roles, send reset links and remove people;
 * reviewers only see the list. Nobody removes themselves or changes their own role, and the team
 * always keeps an owner.
 */
import { randomUUID } from "node:crypto";
import type { TeamDeps } from "./deps.ts";
import { TEAM_MESSAGES, TeamError } from "./errors.ts";
import type { LinkDelivery, LinkSender } from "./link-delivery.ts";
import { type Actor, canManageTeam, hasPassword, type LinkPurpose, type TeamMember, type TeamRole } from "./schema.ts";
import { issueLink } from "./setup-links.ts";
import { MemberExistsError } from "./store.ts";

export interface NewMember {
  readonly name: string;
  /** Trimmed and lower case. */
  readonly email: string;
  readonly role: TeamRole;
}

/** What the Team page lists: never the password hash. */
export interface MemberView {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly role: TeamRole;
  readonly createdAt: string;
  readonly lastLoginAt: string | null;
  /** Added, but the setup link was not used yet. */
  readonly isPending: boolean;
  /** What their avatar shows; null: the initials of the name (lib/team/display-name.ts). */
  readonly displayName: string | null;
  /** A machine account (the QA bot): exempt from the two-factor rule. */
  readonly isMachine: boolean;
}

export interface LinkResult {
  readonly member: TeamMember;
  readonly purpose: LinkPurpose;
  readonly delivery: LinkDelivery;
}

const viewOf = (member: TeamMember): MemberView => ({
  id: member.id,
  name: member.name,
  email: member.email,
  role: member.role,
  createdAt: member.createdAt,
  lastLoginAt: member.lastLoginAt,
  isPending: !hasPassword(member),
  displayName: member.displayName ?? null,
  isMachine: member.isMachine === true,
});

export async function listTeam(deps: TeamDeps): Promise<readonly MemberView[]> {
  return (await deps.store.members.list()).map(viewOf);
}

function requireOwner(actor: Actor): void {
  if (!canManageTeam(actor)) throw new TeamError(TEAM_MESSAGES.ownersOnly);
}

const isSelf = (actor: Actor, memberId: string) => actor.kind === "member" && actor.member.id === memberId;

/** The member an owner wants to change. */
async function memberFor(deps: TeamDeps, actor: Actor, memberId: string): Promise<TeamMember> {
  requireOwner(actor);
  const member = await deps.store.members.findById(memberId);
  if (member === null) throw new TeamError(TEAM_MESSAGES.notFound);
  return member;
}

/** The member an owner wants to change, as long as it is someone else. */
async function otherMember(deps: TeamDeps, actor: Actor, memberId: string): Promise<TeamMember> {
  if (isSelf(actor, memberId)) throw new TeamError(TEAM_MESSAGES.notYourself);
  return memberFor(deps, actor, memberId);
}

/**
 * Refuses to take away the last owner who can log in (by removal, or by a new role): an invited owner
 * without a password does not count, or removing the real one would reopen the break-glass login
 * (security review, finding 7).
 */
async function keepAnOwner(deps: TeamDeps, member: TeamMember): Promise<void> {
  if (member.role !== "owner" || !hasPassword(member)) return;
  const owners = (await deps.store.members.list()).filter((other) => other.role === "owner" && other.id !== member.id && hasPassword(other));
  if (owners.length === 0) throw new TeamError(TEAM_MESSAGES.lastOwner);
}

/** Adds a teammate without a password; they set one through the link. Also used by pnpm team:setup-owner. */
export async function createMember(deps: TeamDeps, input: NewMember): Promise<TeamMember> {
  const member: TeamMember = { id: randomUUID(), ...input, passwordHash: null, createdAt: deps.now().toISOString(), lastLoginAt: null };
  try {
    await deps.store.members.insert(member);
  } catch (error: unknown) {
    if (error instanceof MemberExistsError) throw new TeamError(TEAM_MESSAGES.duplicate(input.email));
    throw error;
  }
  return member;
}

export async function addMember(deps: TeamDeps, actor: Actor, input: NewMember, origin: string, send: LinkSender): Promise<LinkResult> {
  requireOwner(actor);
  const member = await createMember(deps, input);
  return { member, purpose: "setup", delivery: await send(member, await issueLink(deps, member, "setup", origin)) };
}

/**
 * A new link to set a teammate's password. The old password keeps working until the link is used.
 * Never for oneself: the link sets a password without the current one, so a
 * borrowed session could take the account; one's own password changes under Settings, Individual.
 */
export async function sendPasswordLink(deps: TeamDeps, actor: Actor, memberId: string, origin: string, send: LinkSender): Promise<LinkResult> {
  if (isSelf(actor, memberId)) throw new TeamError(TEAM_MESSAGES.ownPasswordLink);
  const member = await memberFor(deps, actor, memberId);
  const link = await issueLink(deps, member, hasPassword(member) ? "reset" : "setup", origin);
  return { member, purpose: link.purpose, delivery: await send(member, link) };
}

export async function changeRole(deps: TeamDeps, actor: Actor, memberId: string, role: TeamRole): Promise<TeamMember> {
  const member = await otherMember(deps, actor, memberId);
  if (member.role === role) return member;
  await keepAnOwner(deps, member);
  if (!(await deps.store.members.update(member.id, { role }))) throw new TeamError(TEAM_MESSAGES.notFound);
  return { ...member, role };
}

/** Removes the teammate with their logins and links: they are out on their next click. */
export async function removeMember(deps: TeamDeps, actor: Actor, memberId: string): Promise<TeamMember> {
  const member = await otherMember(deps, actor, memberId);
  await keepAnOwner(deps, member);
  if (!(await deps.store.members.remove(member.id))) throw new TeamError(TEAM_MESSAGES.notFound);
  return member;
}
