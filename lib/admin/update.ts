import type { Invite } from "../invite/schema.ts";
import type { AdminDeps } from "./deps.ts";
import { ADMIN_MESSAGES, AdminError } from "./errors.ts";

/** A candidate request can save in between; this many fresh reads settle it. */
const MAX_SAVE_ATTEMPTS = 3;

/** The invite behind a card, unless it is unknown or removed. */
export async function requireListedInvite(deps: Pick<AdminDeps, "invites">, token: string): Promise<Invite> {
  const invite = await deps.invites.findByToken(token);
  if (invite === null || invite.removedAt !== null) throw new AdminError(ADMIN_MESSAGES.notFound);
  return invite;
}

/** The company's own fields change; the candidate's state is left exactly as read. */
export const withVersion = (invite: Invite, fields: Partial<Pick<Invite, "deadline" | "extension" | "emailedAt" | "removedAt" | "withdrawn" | "name" | "email" | "feedback">>): Invite => ({
  ...invite,
  ...fields,
  version: invite.version + 1,
});

/**
 * Reads the invite, applies `change` (which throws an AdminError to refuse) and saves it over the
 * version it read. When a candidate request saved first, it reads again and re-decides.
 */
export async function updateInvite(
  deps: Pick<AdminDeps, "invites">,
  token: string,
  change: (invite: Invite) => Invite,
  attempt: number = 1,
): Promise<{ readonly before: Invite; readonly after: Invite }> {
  const before = await requireListedInvite(deps, token);
  const after = change(before);
  if (await deps.invites.save(after, before.version)) return { before, after };
  if (attempt >= MAX_SAVE_ATTEMPTS) throw new AdminError(ADMIN_MESSAGES.changed);
  return updateInvite(deps, token, change, attempt + 1);
}
