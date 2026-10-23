import type { Sandbox } from "@vercel/sandbox";
import { logError } from "../lib/log.ts";
import { SANDBOX_TIMEOUT_MS } from "./config.ts";
import { provisionWorkspace } from "./provision.ts";
import { bootFreshSandbox, bootSandboxFromSnapshot, stopAfterFailure } from "./sandbox.ts";
import { type SshAccess, startSshAccess } from "./ssh/start.ts";
import { newConnectionToken, startOpenVscode, workspaceUrl } from "./vscode.ts";

export interface Workspace {
  readonly sandboxId: string;
  /** Opens VS Code in the browser on the repo folder. Holds the connection token: treat as a secret. */
  readonly url: string;
  /** SSH for desktop editors; null when it could not start (the browser editor still works). */
  readonly ssh: SshAccess | null;
}

export interface CreateWorkspaceOptions {
  /** A snapshot from prepareSnapshot(). Without it, everything is installed from scratch. */
  readonly snapshotId?: string;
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
export async function createWorkspace(options: CreateWorkspaceOptions = {}): Promise<Workspace> {
  const { snapshotId } = options;
  const sandbox: Sandbox = snapshotId
    ? await bootSandboxFromSnapshot(snapshotId, SANDBOX_TIMEOUT_MS)
    : await bootFreshSandbox(SANDBOX_TIMEOUT_MS);

  try {
    if (!snapshotId) await provisionWorkspace(sandbox);
    const token = newConnectionToken();
    const [, ssh] = await Promise.all([startOpenVscode(sandbox, token), startSshOrNull(sandbox)]);
    return { sandboxId: sandbox.name, url: workspaceUrl(sandbox, token), ssh };
  } catch (error: unknown) {
    return stopAfterFailure(sandbox, error);
  }
}
