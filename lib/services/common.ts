import type { Invite } from "../invite/schema.ts";
import { settleStale } from "../invite/transitions.ts";
import { logError } from "../log.ts";
import type { Deps } from "./deps.ts";
import { InviteNotFoundError } from "./errors.ts";

const TOKEN_HINT_LENGTH = 8;

export type Attempt<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: unknown };

/** Runs async work and returns its value or its error, so callers can branch without try/let. */
export async function attempt<T>(work: () => Promise<T>): Promise<Attempt<T>> {
  try {
    return { ok: true, value: await work() };
  } catch (error: unknown) {
    return { ok: false, error };
  }
}

/** The start of a token, enough to find an invite in the logs without leaking the link. */
export function tokenHint(token: string): string {
  return token.slice(0, TOKEN_HINT_LENGTH);
}

/** The candidate's link works for an invite that was sent and not taken back: not removed, not withdrawn, not merely uploaded. */
export function isLinkLive(invite: Invite): boolean {
  return invite.removedAt === null && invite.withdrawn === null && invite.state.status !== "uploaded";
}

/** Loads an invite and settles a crashed boot, reset or submit first. Null for an unknown token, a removed or withdrawn candidate, or one not invited yet. */
export async function findInvite(deps: Deps, token: string): Promise<Invite | null> {
  const invite = await deps.invites.findByToken(token);
  if (invite === null || !isLinkLive(invite)) return null;
  const settled = settleStale(invite, deps.now());
  if (settled === null) return invite;
  return (await deps.invites.save(settled, invite.version)) ? settled : deps.invites.findByToken(token);
}

export async function requireInvite(deps: Deps, token: string): Promise<Invite> {
  const invite = await findInvite(deps, token);
  if (invite === null) throw new InviteNotFoundError();
  return invite;
}

/** Saves a claim over `current`. Null when another request changed the invite first: that one owns the work. */
export async function claim<T extends Invite>(deps: Deps, current: Invite, claimed: T): Promise<T | null> {
  return (await deps.invites.save(claimed, current.version)) ? claimed : null;
}

export interface Commit {
  readonly saved: boolean;
  readonly invite: Invite;
}

/** Saves the outcome of a claim. When the claim was overtaken meanwhile, returns what is stored now. */
export async function commit(deps: Deps, claimed: Invite, next: Invite): Promise<Commit> {
  if (await deps.invites.save(next, claimed.version)) return { saved: true, invite: next };
  return { saved: false, invite: await requireInvite(deps, next.token) };
}

/** Stopping is cleanup: a failure is logged, and the sandbox still stops itself at its timeout. */
export async function stopQuietly(deps: Deps, sandboxId: string, context: string, notice?: string): Promise<void> {
  const stopped = await attempt(() => deps.workspaces.stop(sandboxId, notice));
  if (!stopped.ok) logError(`Stop sandbox ${sandboxId} after ${context}`, stopped.error);
}

/**
 * Saves an outcome that holds a freshly created sandbox. Unless the save lands,
 * the sandbox is stopped again (overtaken claim or a storage error), so none leaks.
 */
export async function commitWorkspace(
  deps: Deps,
  claimed: Invite,
  next: Invite,
  sandboxId: string,
  context: string,
): Promise<Invite> {
  const result = await attempt(() => commit(deps, claimed, next));
  if (result.ok && result.value.saved) return result.value.invite;
  await stopQuietly(deps, sandboxId, context);
  if (!result.ok) throw result.error;
  return result.value.invite;
}
