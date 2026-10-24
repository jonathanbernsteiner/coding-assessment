import { challengeOf } from "../challenges/registry.ts";
import { isPastDeadline } from "../invite/deadline.ts";
import { hasStatus, type Invite, type InviteIn } from "../invite/schema.ts";
import { beginBoot, completeBoot, failBoot } from "../invite/transitions.ts";
import { logError } from "../log.ts";
import { attempt, claim, commit, commitWorkspace, requireInvite, tokenHint } from "./common.ts";
import type { Deps } from "./deps.ts";
import { InviteExpiredError, USER_MESSAGES } from "./errors.ts";

async function createFor(deps: Deps, booting: InviteIn<"booting">): Promise<Invite> {
  const created = await attempt(() => deps.workspaces.create(challengeOf(booting.challengeId)));
  if (!created.ok) {
    logError(`Boot workspace for invite ${tokenHint(booting.token)}`, created.error);
    return (await commit(deps, booting, failBoot(booting, USER_MESSAGES.bootFailed))).invite;
  }
  const active = completeBoot(booting, created.value, deps.now());
  return commitWorkspace(deps, booting, active, created.value.sandboxId, "an unsaved boot");
}

/**
 * Boots the candidate's workspace and starts the clock. Idempotent: once an invite is
 * booting or further along, a second boot (double click, second tab, reload) changes nothing.
 */
export async function bootWorkspace(deps: Deps, token: string): Promise<Invite> {
  const invite = await requireInvite(deps, token);
  if (!hasStatus(invite, "invited")) return invite;
  if (isPastDeadline(invite.deadline, deps.now())) throw new InviteExpiredError();

  const booting = await claim(deps, invite, beginBoot(invite, deps.now()));
  if (booting === null) return requireInvite(deps, token);
  return createFor(deps, booting);
}
