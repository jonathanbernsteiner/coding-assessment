/**
 * Settings > Individual: a member's own profile (name, contact email) and password. Only a member
 * logged in with their own password changes these; the shared break-glass login has no profile.
 */
import type { TeamDeps } from "./deps.ts";
import { TEAM_MESSAGES, TeamError } from "./errors.ts";
import type { ProfileForm } from "./forms.ts";
import { hashPassword } from "./password.ts";
import { weakPasswordProblem } from "./password-strength.ts";
import { confirmPassword } from "./reauth.ts";
import type { Actor, TeamMember } from "./schema.ts";
import { startSession } from "./session.ts";
import { MemberExistsError } from "./store.ts";
import { endLogins } from "./two-factor.ts";
import { joinName, type SplitName, splitName } from "./names.ts";

export { joinName, type SplitName, splitName };

/** The logged-in member, or the message that the shared login has no profile to change. */
function ownMember(actor: Actor): TeamMember {
  if (actor.kind !== "member") throw new TeamError(TEAM_MESSAGES.ownLoginOnly);
  return actor.member;
}

/**
 * Saves the Profile card: the name from first and last name, and the contact email (which is the
 * login email). A new email needs the current password: whoever holds the login email can reset the
 * password, so a borrowed session must not be able to move it.
 */
export async function updateProfile(deps: TeamDeps, actor: Actor, form: ProfileForm, address: string): Promise<TeamMember> {
  const member = ownMember(actor);
  if (form.email !== member.email) {
    if (form.currentPassword === undefined || form.currentPassword === "") throw new TeamError(TEAM_MESSAGES.emailNeedsPassword);
    await confirmPassword(deps, member, form.currentPassword, address);
  }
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

/**
 * Change password: the current one must match (behind the login rate limit), the new one must be
 * new; it is hashed with scrypt and every other login of the member ends.
 */
export async function changePassword(deps: TeamDeps, actor: Actor, current: string, next: string, address: string): Promise<ChangedPassword> {
  const member = ownMember(actor);
  await confirmPassword(deps, member, current, address);
  if (current === next) throw new TeamError(TEAM_MESSAGES.samePassword);
  const weak = weakPasswordProblem(next, member);
  if (weak !== null) throw new TeamError(weak);
  const passwordHash = await hashPassword(next, deps.passwordParams);
  if (!(await deps.store.members.update(member.id, { passwordHash }))) throw new TeamError(TEAM_MESSAGES.notFound);
  await endLogins(deps, member.id);
  const updated: TeamMember = { ...member, passwordHash };
  return { member: updated, cookie: await startSession(deps, updated) };
}
