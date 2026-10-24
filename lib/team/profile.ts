/**
 * Settings > Individual: a member's own profile (name, contact email) and password. Only a member
 * logged in with their own password changes these; the shared break-glass login has no profile.
 */
import type { TeamDeps } from "./deps.ts";
import { TEAM_MESSAGES, TeamError } from "./errors.ts";
import type { ProfileForm } from "./forms.ts";
import { hashPassword, verifyPassword } from "./password.ts";
import type { Actor, TeamMember } from "./schema.ts";
import { startSession } from "./session.ts";
import { MemberExistsError } from "./store.ts";

export interface SplitName {
  readonly firstName: string;
  readonly lastName: string;
}

/** "Max von Berg" → "Max von" and "Berg": the last word is the last name, the rest the first. */
export function splitName(name: string): SplitName {
  const words = name.trim().split(/\s+/).filter((word) => word !== "");
  if (words.length <= 1) return { firstName: words[0] ?? "", lastName: "" };
  return { firstName: words.slice(0, -1).join(" "), lastName: words[words.length - 1] ?? "" };
}

export const joinName = ({ firstName, lastName }: SplitName): string => `${firstName} ${lastName}`.trim();

/** The logged-in member, or the message that the shared login has no profile to change. */
function ownMember(actor: Actor): TeamMember {
  if (actor.kind !== "member") throw new TeamError(TEAM_MESSAGES.ownLoginOnly);
  return actor.member;
}

/** Saves the Profile card: the name from first and last name, and the contact email (which is the login email). */
export async function updateProfile(deps: TeamDeps, actor: Actor, form: ProfileForm): Promise<TeamMember> {
  const member = ownMember(actor);
  const changes = { name: joinName(form), email: form.email };
  try {
    if (!(await deps.store.members.update(member.id, changes))) throw new TeamError(TEAM_MESSAGES.notFound);
  } catch (error: unknown) {
    if (error instanceof MemberExistsError) throw new TeamError(TEAM_MESSAGES.duplicate(form.email));
    throw error;
  }
  return { ...member, ...changes };
}

export interface ChangedPassword {
  readonly member: TeamMember;
  /** The fresh login's cookie value: every other login of the member ended. */
  readonly cookie: string;
}

/** Change password: the current one must match; the new one is hashed with scrypt and the member's other logins end. */
export async function changePassword(deps: TeamDeps, actor: Actor, current: string, next: string): Promise<ChangedPassword> {
  const member = ownMember(actor);
  const stored = member.passwordHash;
  if (stored === null || !(await verifyPassword(current, stored))) throw new TeamError(TEAM_MESSAGES.wrongPassword);
  const passwordHash = await hashPassword(next, deps.passwordParams);
  if (!(await deps.store.members.update(member.id, { passwordHash }))) throw new TeamError(TEAM_MESSAGES.notFound);
  await deps.store.sessions.removeAllOf(member.id);
  const updated: TeamMember = { ...member, passwordHash };
  return { member: updated, cookie: await startSession(deps, updated) };
}
