/** One role's slice of the company board: its invites and its challenges as filter choices. Pure. */
import { challengesOfRole, type Role } from "../challenges/roles.ts";
import type { Invite } from "../invite/schema.ts";
import type { FilterOption } from "./board-filter.ts";

/** The invites of the role's challenges. */
export function invitesOfRole(invites: readonly Invite[], role: Role): readonly Invite[] {
  const challengeIds = new Set(challengesOfRole(role).map((challenge) => challenge.id));
  return invites.filter((invite) => challengeIds.has(invite.challengeId));
}

/** The Challenge filter's and the Invite dialog's choices for this role. */
export const roleChallengeOptions = (role: Role): readonly FilterOption[] => challengesOfRole(role).map(({ id, title }) => ({ value: id, label: title }));
