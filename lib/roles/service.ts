/**
 * What the company side does with roles: New role, the Details card's Save, Mark as filled and
 * Reopen role. Every change compares the version the form was filled from, like a challenge's
 * Configuration save. A RoleError's message is safe to show on the page.
 */
import type { ChallengeCatalog } from "../challenges/store.ts";
import type { Role, RoleForm } from "./schema.ts";
import { slugOf } from "./slug.ts";
import type { RoleCatalog } from "./store.ts";
import { ROLE_FORM_MESSAGES, ROLE_MESSAGES } from "./texts.ts";

/** Refused for a reason the page can show. */
export class RoleError extends Error {
  name = "RoleError";
}

export interface RoleDeps {
  readonly roles: RoleCatalog;
  /** Renaming a role renames the `role` of its challenges, which is how they are linked. */
  readonly challenges: ChallengeCatalog;
  readonly now: () => Date;
}

const sameTitle = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** A title already in use by another role; two roles with one title could not be told apart from a challenge. */
function refuseTakenTitle(roles: readonly Role[], title: string, ownId: string | null): void {
  if (roles.some((role) => role.id !== ownId && sameTitle(role.title, title))) throw new RoleError(ROLE_MESSAGES.titleTaken);
}

/** The record's fields from the form: every location picked, the first also as `location` (read by the code from before several locations). */
const fieldsOf = (form: RoleForm) => ({ title: form.title, team: form.team, location: form.locations[0] ?? "", locations: form.locations, employmentType: form.employmentType });

/** New role: an open role with the id made from its title. Throws RoleError when the title or its slug is taken. */
export async function createRole(deps: Pick<RoleDeps, "roles" | "now">, form: RoleForm): Promise<Role> {
  const id = slugOf(form.title);
  const existing = await deps.roles.list();
  refuseTakenTitle(existing, form.title, null);
  if (existing.some((role) => role.id === id)) throw new RoleError(ROLE_MESSAGES.titleTaken);
  const at = deps.now().toISOString();
  const role: Role = { ...fieldsOf(form), id, isOpen: true, createdAt: at, updatedAt: at, version: 1 };
  if (!(await deps.roles.create(role))) throw new RoleError(ROLE_MESSAGES.titleTaken);
  return role;
}

/** The record at the version the form was filled from; anything else means someone saved in between. */
async function currentAt(roles: RoleCatalog, id: string, expectedVersion: number): Promise<Role> {
  const current = await roles.get(id);
  if (current.version !== expectedVersion) throw new RoleError(ROLE_FORM_MESSAGES.savedMeanwhile);
  return current;
}

async function replace(deps: Pick<RoleDeps, "roles" | "now">, current: Role, change: Partial<Pick<Role, "title" | "team" | "location" | "locations" | "employmentType" | "isOpen">>): Promise<Role> {
  const next: Role = { ...current, ...change, updatedAt: deps.now().toISOString(), version: current.version + 1 };
  if (!(await deps.roles.save(next, current.version))) throw new RoleError(ROLE_FORM_MESSAGES.savedMeanwhile);
  return next;
}

/** The challenges of a renamed role keep pointing at it: their `role` takes the new title. */
async function renameChallenges(deps: Pick<RoleDeps, "challenges" | "now">, from: string, to: string): Promise<void> {
  const challenges = (await deps.challenges.list()).filter((challenge) => challenge.role === from);
  const saved = await Promise.all(challenges.map((challenge) => deps.challenges.save({ ...challenge, role: to, updatedAt: deps.now().toISOString(), version: challenge.version + 1 }, challenge.version)));
  const lost = challenges.filter((_, index) => saved[index] !== true);
  if (lost.length > 0) throw new Error(`Role "${to}": the challenges ${lost.map((challenge) => challenge.id).join(", ")} could not be renamed from "${from}"`);
}

/** The Details card's Save: title, team, locations and employment type, at the expected version. */
export async function updateRole(deps: RoleDeps, id: string, expectedVersion: number, form: RoleForm): Promise<Role> {
  const current = await currentAt(deps.roles, id, expectedVersion);
  refuseTakenTitle(await deps.roles.list(), form.title, current.id);
  const next = await replace(deps, current, fieldsOf(form));
  if (next.title !== current.title) await renameChallenges(deps, current.title, next.title);
  return next;
}

/** Mark as filled: from then on the role refuses new invites. The last open role may be filled too. */
export async function markFilled(deps: Pick<RoleDeps, "roles" | "now">, id: string, expectedVersion: number): Promise<Role> {
  const current = await currentAt(deps.roles, id, expectedVersion);
  if (!current.isOpen) throw new RoleError(ROLE_MESSAGES.alreadyFilled);
  return replace(deps, current, { isOpen: false });
}

/**
 * Delete role: for a role made by mistake. Only a role no
 * assessment names (archived ones included) goes, so no candidate loses its board, and never the last one.
 */
export async function deleteRole(deps: RoleDeps, id: string, expectedVersion: number): Promise<Role> {
  const current = await currentAt(deps.roles, id, expectedVersion);
  if ((await deps.challenges.list()).some((challenge) => challenge.role === current.title)) throw new RoleError(ROLE_MESSAGES.hasAssessments);
  if ((await deps.roles.list()).length <= 1) throw new RoleError(ROLE_MESSAGES.lastRole);
  if (!(await deps.roles.delete(id, expectedVersion))) throw new RoleError(ROLE_FORM_MESSAGES.savedMeanwhile);
  return current;
}

/** Reopen role: invites work again. */
export async function reopenRole(deps: Pick<RoleDeps, "roles" | "now">, id: string, expectedVersion: number): Promise<Role> {
  const current = await currentAt(deps.roles, id, expectedVersion);
  if (current.isOpen) throw new RoleError(ROLE_MESSAGES.alreadyOpen);
  return replace(deps, current, { isOpen: true });
}
