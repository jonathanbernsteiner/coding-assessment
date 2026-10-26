import type { Sandbox } from "@vercel/sandbox";
import type { Challenge } from "../lib/challenges/schema.ts";
import { DISK_STARTER_SOURCE, type StarterSource } from "../lib/challenges/starter-source.ts";
import { logError } from "../lib/log.ts";
import { sandboxTimeoutMsOf } from "./config.ts";
import { provisionWorkspace } from "./provision.ts";
import { bootFreshSandbox, bootSandboxFromSnapshot, stopAfterFailure } from "./sandbox.ts";
import { enableLiveHistory } from "./shell-capture.ts";
import { type SshAccess, startSshAccess } from "./ssh/start.ts";
import { runScript } from "./run-script.ts";
import { newConnectionToken, startOpenVscode, workspaceUrl } from "./vscode.ts";
import { embedPatchScript } from "./walkthrough-ide-patch.ts";

export interface Workspace {
  readonly sandboxId: string;
  /** Opens VS Code in the browser on the repo folder. Holds the connection token: treat as a secret. */
  readonly url: string;
  /** SSH for desktop editors; null when it could not start (the browser editor still works). */
  readonly ssh: SshAccess | null;
}

export interface CreateWorkspaceOptions {
  readonly challenge: Challenge;
  /** The challenge's snapshot from prepareSnapshot(). Without it, everything is installed from scratch. */
  readonly snapshotId?: string;
  /** Where the starter files come from when there is no snapshot; the repo folder by default. */
  readonly starter?: StarterSource;
}

/**
 * Desktop editors are an extra: a snapshot from before SSH, or a failing sshd, must not cost
 * the candidate the browser workspace. The failure is logged and the page offers Browser only.
 */
async function startSshOrNull(sandbox: Sandbox): Promise<SshAccess | null> {
  try {
    return await startSshAccess(sandbox);
  } catch (error: unknown) {
    logError(`Start SSH access in sandbox ${sandbox.name}`, error);
    return null;
  }
}

/**
 * Creates a candidate sandbox with the challenge repo, VS Code in the browser and SSH for desktop editors.
 * Stops the sandbox again if any required step fails.
 */
export async function createWorkspace({ challenge, snapshotId, starter = DISK_STARTER_SOURCE }: CreateWorkspaceOptions): Promise<Workspace> {
  const timeoutMs = sandboxTimeoutMsOf(challenge);
  const sandbox: Sandbox = snapshotId ? await bootSandboxFromSnapshot(snapshotId, timeoutMs) : await bootFreshSandbox(timeoutMs);

  try {
    if (!snapshotId) await provisionWorkspace(sandbox, challenge, starter);
    // The editor opens inside the app's own page (/c/<token>/editor), which says so once the assessment is submitted.
    await runScript(sandbox, "Let the editor open inside the app", embedPatchScript());
    const token = newConnectionToken();
    // The terminals' live history (Live activity's commands) is set before anyone can open one; best effort.
    const [, ssh] = await Promise.all([startOpenVscode(sandbox, token, { challengeId: challenge.id }), startSshOrNull(sandbox), enableLiveHistory(sandbox)]);
    return { sandboxId: sandbox.name, url: workspaceUrl(sandbox, token, challenge.id), ssh };
  } catch (error: unknown) {
    return stopAfterFailure(sandbox, error);
  }
}
