"use server";

import { refresh } from "next/cache";
import { ADMIN_MESSAGES } from "../../../lib/admin/errors.ts";
import { firstIssue } from "../../../lib/admin/forms.ts";
import { loadConfig } from "../../../lib/config.ts";
import { logError, logInfo } from "../../../lib/log.ts";
import { describeRoleChange, describeRoleDeletion } from "../../../lib/roles/change-log.ts";
import { type Role, roleFormSchema, roleIdSchema, roleVersionSchema } from "../../../lib/roles/schema.ts";
import { createRole, deleteRole, markFilled, reopenRole, type RoleDeps, RoleError, updateRole } from "../../../lib/roles/service.ts";
import { UnknownRoleError } from "../../../lib/roles/store.ts";
import { ROLE_FORM_MESSAGES, ROLE_MESSAGES } from "../../../lib/roles/texts.ts";
import { currentReviewer } from "../../../lib/server/current-reviewer.ts";
import { createStores } from "../../../lib/storage/stores.ts";
import { failure } from "../../../lib/server/action-failure.ts";

export type RoleResult = { readonly ok: true; readonly role: Role } | { readonly ok: false; readonly message: string };


/** Session check, then the work; a RoleError's text is shown, a change is written to the server log, anything else is logged. */
async function guarded(
  label: string,
  work: (deps: RoleDeps) => Promise<{ readonly before: Role | null; readonly after: Role }>,
  describe: (before: Role | null, after: Role, reviewer: Parameters<typeof describeRoleChange>[2]) => string = describeRoleChange,
): Promise<RoleResult> {
  const reviewer = await currentReviewer();
  if (reviewer === null) return failure(ADMIN_MESSAGES.loggedOut);
  try {
    const { roles, challenges } = createStores(loadConfig().storage, reviewer);
    const { before, after } = await work({ roles, challenges, now: () => new Date() });
    logInfo(`[role] ${describe(before, after, reviewer)}`);
    refresh();
    return { ok: true, role: after };
  } catch (error: unknown) {
    if (error instanceof RoleError) return failure(error.message);
    if (error instanceof UnknownRoleError) return failure(ROLE_MESSAGES.unknown);
    logError(`${label} action`, error);
    return failure(ADMIN_MESSAGES.unexpected);
  }
}

function idOf(raw: unknown): string | null {
  const parsed = roleIdSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

function versionOf(raw: unknown): number | null {
  const parsed = roleVersionSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/** New role, Create: an open role from the title, team, location and employment type. */
export async function createRoleAction(input: unknown): Promise<RoleResult> {
  const form = roleFormSchema.safeParse(input);
  if (!form.success) return failure(firstIssue(form.error));
  return guarded("Create role", async (deps) => ({ before: null, after: await createRole(deps, form.data) }));
}

/** The Details card, Save: the fields at the version the form was filled from. */
export async function updateRoleAction(rawId: unknown, rawVersion: unknown, input: unknown): Promise<RoleResult> {
  const id = idOf(rawId);
  if (id === null) return failure(ROLE_MESSAGES.unknown);
  const version = versionOf(rawVersion);
  if (version === null) return failure(ROLE_FORM_MESSAGES.savedMeanwhile);
  const form = roleFormSchema.safeParse(input);
  if (!form.success) return failure(firstIssue(form.error));
  return guarded("Update role", async (deps) => ({ before: await deps.roles.get(id), after: await updateRole(deps, id, version, form.data) }));
}

export async function markFilledAction(rawId: unknown, rawVersion: unknown): Promise<RoleResult> {
  const id = idOf(rawId);
  if (id === null) return failure(ROLE_MESSAGES.unknown);
  const version = versionOf(rawVersion);
  if (version === null) return failure(ROLE_FORM_MESSAGES.savedMeanwhile);
  return guarded("Mark role as filled", async (deps) => ({ before: await deps.roles.get(id), after: await markFilled(deps, id, version) }));
}

export async function reopenRoleAction(rawId: unknown, rawVersion: unknown): Promise<RoleResult> {
  const id = idOf(rawId);
  if (id === null) return failure(ROLE_MESSAGES.unknown);
  const version = versionOf(rawVersion);
  if (version === null) return failure(ROLE_FORM_MESSAGES.savedMeanwhile);
  return guarded("Reopen role", async (deps) => ({ before: await deps.roles.get(id), after: await reopenRole(deps, id, version) }));
}

/** Delete role on the row menu: only a role without assessments, never the last one (lib/roles/service.ts). */
export async function deleteRoleAction(rawId: unknown, rawVersion: unknown): Promise<RoleResult> {
  const id = idOf(rawId);
  if (id === null) return failure(ROLE_MESSAGES.unknown);
  const version = versionOf(rawVersion);
  if (version === null) return failure(ROLE_FORM_MESSAGES.savedMeanwhile);
  return guarded(
    "Delete role",
    async (deps) => {
      const deleted = await deleteRole(deps, id, version);
      return { before: deleted, after: deleted };
    },
    (_before, after, reviewer) => describeRoleDeletion(after, reviewer),
  );
}
