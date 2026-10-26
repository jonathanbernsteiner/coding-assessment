/**
 * Settings > Individual: a member's own profile (name, contact email) and password. Only a member
 * logged in with their own password changes these; the shared break-glass login has no profile.
 */
import type { TeamDeps } from "./deps.ts";
import { storedDisplayName } from "./display-name.ts";
import { type EmailChangeMail, type EmailChangeOutcome, requestEmailChange } from "./email-change.ts";
import { TEAM_MESSAGES, TeamError } from "./errors.ts";
import type { ProfileForm } from "./forms.ts";
import { hashPassword } from "./password.ts";
import { weakPasswordProblem } from "./password-strength.ts";
import { confirmPassword } from "./reauth.ts";
import type { Actor, TeamMember } from "./schema.ts";
import { startSession } from "./session.ts";
import { endLogins } from "./two-factor.ts";
import { notifyMember } from "./security-notice.ts";
import { joinName, type SplitName, splitName } from "./names.ts";

export { joinName, type SplitName, splitName };

/** The logged-in member, or the message that the shared login has no profile to change. */
function ownMember(actor: Actor): TeamMember {
  if (actor.kind !== "member") throw new TeamError(TEAM_MESSAGES.ownLoginOnly);
  return actor.member;
}

export interface SavedProfile {
  readonly member: TeamMember;
  /** Null when the email stayed; otherwise changed at once (sending off) or waiting for the new address to confirm. */
  readonly emailChange: EmailChangeOutcome | null;
}

/**
 * Saves the Profile card: the name from first and last name, the display name (null when empty or
 * the same as the initials, so it follows the name) and the contact email, which is the login email.
 * A new email goes through lib/team/email-change.ts first (current password, every other login
 * ended, confirmed by link while sending is on), so a refused one changes nothing.
 */
export async function updateProfile(deps: TeamDeps, actor: Actor, form: ProfileForm, address: string, mail: EmailChangeMail): Promise<SavedProfile> {
  const member = ownMember(actor);
  const emailChange = form.email === member.email ? null : await requestEmailChange(deps, actor, { newEmail: form.email, currentPassword: form.currentPassword, address }, mail);
  const name = joinName(form);
  const changes = { name, displayName: storedDisplayName(form.displayName ?? "", name) };
  if (!(await deps.store.members.update(member.id, changes))) throw new TeamError(TEAM_MESSAGES.notFound);
  const email = emailChange?.kind === "changed" ? emailChange.member.email : member.email;
  return { member: { ...member, ...changes, email }, emailChange };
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
  await notifyMember(deps, member, "password-changed");
  const updated: TeamMember = { ...member, passwordHash };
  return { member: updated, cookie: await startSession(deps, updated) };
}
