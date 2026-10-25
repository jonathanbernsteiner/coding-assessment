import { repoDirOf } from "../../workspace/config.ts";
import { SANDBOX_USER } from "../../workspace/ssh/config.ts";
import { hasStatus, type Invite } from "../invite/schema.ts";
import { endsAtMs } from "../invite/timer.ts";
import { logError } from "../log.ts";
import { WorkspaceGoneError } from "../workspace-gateway.ts";
import { tokenHint } from "./common.ts";
import type { Deps } from "./deps.ts";
import { enterWorkspace } from "./enter.ts";
import { USER_MESSAGES, UserFacingError } from "./errors.ts";
import { syncInvite } from "./sync.ts";

/** What the coding-assessment client needs to write its SSH alias. */
export interface DesktopConnection {
  readonly user: string;
  readonly remoteDir: string;
  /** The challenge's README in the repo: the client opens it with the folder, so the task shows first. */
  readonly readmePath: string;
  readonly bridgeUrl: string;
  readonly hostKey: string;
  /** When the clock runs out; the client removes its SSH entry after this. */
  readonly endsAt: string;
}

function runningWorkspace(invite: Invite | null) {
  if (invite === null) throw new UserFacingError(USER_MESSAGES.invalidLink);
  if (!hasStatus(invite, "active") || invite.state.workspace === null) throw new UserFacingError(USER_MESSAGES.workspaceNotRunning);
  if (invite.state.workspace.ssh === null) throw new UserFacingError(USER_MESSAGES.noDesktopAccess);
  return { ...invite.state.workspace, ssh: invite.state.workspace.ssh };
}

async function authorize(deps: Deps, token: string, sandboxId: string, publicKey: string): Promise<void> {
  try {
    await deps.workspaces.authorizeKey(sandboxId, publicKey);
  } catch (error: unknown) {
    logError(`Authorize SSH key for invite ${tokenHint(token)}`, error);
    throw new UserFacingError(error instanceof WorkspaceGoneError ? USER_MESSAGES.workspaceNotRunning : USER_MESSAGES.unexpected);
  }
}

/**
 * A desktop editor connects: the candidate's public key may log in to the workspace, and this
 * first connect starts the clock like opening the browser editor does. Throws UserFacingError
 * with what the candidate should do when the workspace is not running or has no SSH.
 */
export async function connectDesktopEditor(deps: Deps, token: string, publicKey: string): Promise<DesktopConnection> {
  const invite = await syncInvite(deps, token);
  const workspace = runningWorkspace(invite);
  // Desktop editors were off when this invite was made: no key is authorised, so no desktop editor gets in.
  if (invite !== null && !invite.desktopEditors) throw new UserFacingError(USER_MESSAGES.browserOnly);
  await authorize(deps, token, workspace.sandboxId, publicKey);
  const entered = await enterWorkspace(deps, token);
  const startedAt = hasStatus(entered, "active") ? entered.state.startedAt : null;
  const challenge = await deps.challenges.get(entered.challengeId);
  if (startedAt === null) throw new UserFacingError(USER_MESSAGES.enterFailed);
  const remoteDir = repoDirOf(entered.challengeId);
  return {
    user: SANDBOX_USER,
    remoteDir,
    readmePath: `${remoteDir}/${challenge.readme}`,
    bridgeUrl: workspace.ssh.bridgeUrl,
    hostKey: workspace.ssh.hostKey,
    endsAt: new Date(endsAtMs(startedAt, deps.timeLimitMsOf(challenge))).toISOString(),
  };
}
