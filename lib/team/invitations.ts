/**
 * Pending invitations: teammates an owner invited who have not set their password yet. They live
 * in the team store as members without a password, their open setup link beside them; no table of
 * their own. Resend issues a new link (the older one stops working); Revoke removes the member.
 */
import type { TeamDeps } from "./deps.ts";
import { TEAM_MESSAGES, TeamError } from "./errors.ts";
import type { LinkSender } from "./link-delivery.ts";
import { type LinkResult, removeMember, sendPasswordLink } from "./members.ts";
import { type Actor, hasPassword, type TeamMember, type TeamRole } from "./schema.ts";

export interface PendingInvitation {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly role: TeamRole;
  /** When the newest link was issued; the member's creation when no link is open any more. */
  readonly sentAt: string;
}

const isPending = (member: TeamMember) => !hasPassword(member);

/** Everyone invited but not yet set up, oldest invitation first. */
export async function listPendingInvitations(deps: TeamDeps): Promise<readonly PendingInvitation[]> {
  const pending = (await deps.store.members.list()).filter(isPending);
  return Promise.all(
    pending.map(async (member) => {
      const link = await deps.store.links.latestOf(member.id);
      return { id: member.id, name: member.name, email: member.email, role: member.role, sentAt: link?.createdAt ?? member.createdAt };
    }),
  );
}

async function pendingMember(deps: TeamDeps, memberId: string): Promise<TeamMember> {
  const member = await deps.store.members.findById(memberId);
  if (member === null) throw new TeamError(TEAM_MESSAGES.notFound);
  if (!isPending(member)) throw new TeamError(TEAM_MESSAGES.notPending);
  return member;
}

/** A fresh setup link for a pending teammate, emailed or handed back to copy; the older link stops working. */
export async function resendInvitation(deps: TeamDeps, actor: Actor, memberId: string, origin: string, send: LinkSender): Promise<LinkResult> {
  await pendingMember(deps, memberId);
  return sendPasswordLink(deps, actor, memberId, origin, send);
}

/** Takes the invitation back: the pending teammate and their link are removed. */
export async function revokeInvitation(deps: TeamDeps, actor: Actor, memberId: string): Promise<TeamMember> {
  await pendingMember(deps, memberId);
  return removeMember(deps, actor, memberId);
}
