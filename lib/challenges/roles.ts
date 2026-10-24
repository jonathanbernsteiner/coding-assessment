/**
 * The roles the challenges hire for (challenges/roles.json): the role page's title and chips.
 * A challenge belongs to the role whose title its settings name. Pure, no Node imports.
 */
import { z } from "zod";
import registeredRoles from "../../challenges/roles.json" with { type: "json" };
import { CHALLENGES, challengeOf, DEFAULT_CHALLENGE_ID } from "./registry.ts";
import { type Challenge, CHALLENGE_ID_PATTERN } from "./schema.ts";

const MAX_ID_LENGTH = 60;
const MAX_LABEL_LENGTH = 80;

const label = z.string().trim().min(1).max(MAX_LABEL_LENGTH);

export const roleSchema = z
  .object({
    /** The role page's path segment: lower case letters, digits and single dashes. */
    id: z.string().max(MAX_ID_LENGTH).regex(CHALLENGE_ID_PATTERN, "A role id is lower case letters, digits and single dashes, starting with a letter"),
    /** Must equal the `role` of each of its challenges. */
    title: label,
    location: label,
    employmentType: label,
    team: label,
  })
  .strict();

export type Role = Readonly<z.infer<typeof roleSchema>>;

/** Validates the role list against the challenges: unique ids and titles, and a role for every challenge. */
export function parseRoles(raw: unknown, challenges: readonly Challenge[]): readonly Role[] {
  const parsed = z.array(roleSchema).min(1).safeParse(raw);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((issue) => `${issue.path.join(".") || "roles"}: ${issue.message}`);
    throw new Error(`challenges/roles.json is invalid: ${problems.join("; ")}`);
  }
  const roles = parsed.data;
  const repeated = roles.find((role, index) => roles.findIndex((other) => other.id === role.id || other.title === role.title) !== index);
  if (repeated !== undefined) throw new Error(`challenges/roles.json lists "${repeated.title}" twice`);
  const orphan = challenges.find((challenge) => !roles.some((role) => role.title === challenge.role));
  if (orphan !== undefined) throw new Error(`Challenge "${orphan.id}" names the role "${orphan.role}", which challenges/roles.json does not list`);
  return roles;
}

export const ROLES: readonly Role[] = parseRoles(registeredRoles, CHALLENGES);

/** The roles list; each role's page sits under it. */
export const ROLES_PATH = "/r/roles";
export const rolePath = (roleId: string) => `${ROLES_PATH}/${roleId}`;

export function findRole(roleId: string): Role | null {
  return ROLES.find((role) => role.id === roleId) ?? null;
}

/** The challenges a role hires with, in registry order. */
export function challengesOfRole(role: Role, challenges: readonly Challenge[] = CHALLENGES): readonly Challenge[] {
  return challenges.filter((challenge) => challenge.role === role.title);
}

/** The role a challenge belongs to; parseRoles guarantees there is one. */
export function roleOfChallenge(challenge: Challenge, roles: readonly Role[] = ROLES): Role {
  const role = roles.find((candidate) => candidate.title === challenge.role);
  if (role === undefined) throw new Error(`No role for challenge "${challenge.id}"`);
  return role;
}

/** The chips under the role title: "Remote", "Full Time", "Engineering". */
export const roleChipsOf = (role: Role): readonly string[] => [role.location, role.employmentType, role.team];

/** The page of the default challenge's role: where the old invite page and the Invite shortcut lead. */
export const defaultRolePath = () => rolePath(roleOfChallenge(challengeOf(DEFAULT_CHALLENGE_ID)).id);
