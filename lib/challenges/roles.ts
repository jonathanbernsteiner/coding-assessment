/**
 * The seed roles (challenges/roles.json) and the role paths. The stored roles (lib/roles/store.ts,
 * `Stores.roles`) are what the pages read; the seeds only fill an empty store once. A challenge
 * belongs to the role whose title its settings name. Pure, no Node imports.
 */
import { z } from "zod";
import registeredRoles from "../../challenges/roles.json" with { type: "json" };
import { employmentTypeLabel } from "../roles/options.ts";
import { type Role, roleSeedSchema } from "../roles/schema.ts";
import { CHALLENGE_SEEDS, DEFAULT_CHALLENGE_ID, seedOf } from "./registry.ts";
import type { Challenge } from "./schema.ts";

export type { Role } from "../roles/schema.ts";

/** A role as the pages show it: the employment type as its label ("Full Time"), everything else as stored. */
export type RoleView = Omit<Role, "employmentType"> & { readonly employmentType: string };

export const roleViewOf = (role: Role): RoleView => ({ ...role, employmentType: employmentTypeLabel(role.employmentType) });

/** The seeds' first version; the day the list was written. */
const SEED_VERSION = 1;
const SEED_WRITTEN_AT = "2026-10-24T00:00:00.000Z";

/** Validates the seed list against the challenges: unique ids and titles, and a role for every challenge. Every seed starts open. */
export function parseSeedRoles(raw: unknown, challenges: readonly Challenge[]): readonly Role[] {
  const parsed = z.array(roleSeedSchema).min(1).safeParse(raw);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((issue) => `${issue.path.join(".") || "roles"}: ${issue.message}`);
    throw new Error(`challenges/roles.json is invalid: ${problems.join("; ")}`);
  }
  const seeds = parsed.data;
  const repeated = seeds.find((role, index) => seeds.findIndex((other) => other.id === role.id || other.title === role.title) !== index);
  if (repeated !== undefined) throw new Error(`challenges/roles.json lists "${repeated.title}" twice`);
  const orphan = challenges.find((challenge) => !seeds.some((role) => role.title === challenge.role));
  if (orphan !== undefined) throw new Error(`Challenge "${orphan.id}" names the role "${orphan.role}", which challenges/roles.json does not list`);
  return seeds.map((seed) => ({ ...seed, isOpen: true, createdAt: SEED_WRITTEN_AT, updatedAt: SEED_WRITTEN_AT, version: SEED_VERSION }));
}

export const ROLE_SEEDS: readonly Role[] = parseSeedRoles(registeredRoles, CHALLENGE_SEEDS);

/**
 * The seeds under their old name, for the readers that still take a role list without a store at hand
 * (the role board page, the Challenges cards' default). A page that can reads `Stores.roles`.
 */
export const ROLES: readonly Role[] = ROLE_SEEDS;

/** The roles list; each role's page sits under it, its Settings tab under that. */
export const ROLES_PATH = "/r/roles";
export const rolePath = (roleId: string) => `${ROLES_PATH}/${roleId}`;
/** A role's Settings tab, under its board's path. */
export const settingsPathOf = (boardPath: string) => `${boardPath}/settings`;
export const roleSettingsPath = (roleId: string) => settingsPathOf(rolePath(roleId));

/** The seed with this id, as shown; a page with the store at hand uses `roleViewOf(await stores.roles.find(id))`. */
export function findRole(roleId: string): RoleView | null {
  const seed = ROLE_SEEDS.find((role) => role.id === roleId);
  return seed === undefined ? null : roleViewOf(seed);
}

/** The role a challenge names, in a loaded list; null when the list has none (a stale seed list after a rename). */
export function findRoleByTitle(roles: readonly Role[], title: string): Role | null {
  return roles.find((role) => role.title === title) ?? null;
}

/** The challenges a role hires with, in registry order. */
export function challengesOfRole(role: Pick<Role, "title">, challenges: readonly Challenge[]): readonly Challenge[] {
  return challenges.filter((challenge) => challenge.role === role.title);
}

/** The role a challenge belongs to; parseSeedRoles guarantees one among the seeds. */
export function roleOfChallenge(challenge: Challenge, roles: readonly Role[] = ROLE_SEEDS): Role {
  const role = findRoleByTitle(roles, challenge.role);
  if (role === null) throw new Error(`No role for challenge "${challenge.id}"`);
  return role;
}

/** The chips under the role title: every location ("Remote", "Munich"), "Full Time", "Engineering". */
export const roleChipsOf = (role: Role): readonly string[] => [...role.locations, employmentTypeLabel(role.employmentType), role.team];

/** The page of the default challenge's role: where the old invite page and the Invite shortcut lead. */
export const defaultRolePath = () => rolePath(roleOfChallenge(seedOf(DEFAULT_CHALLENGE_ID)).id);
