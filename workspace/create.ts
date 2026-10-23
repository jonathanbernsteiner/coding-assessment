import type { Sandbox } from "@vercel/sandbox";
import { SANDBOX_TIMEOUT_MS } from "./config.ts";
import { provisionWorkspace } from "./provision.ts";
import { bootFreshSandbox, bootSandboxFromSnapshot, stopAfterFailure } from "./sandbox.ts";
import { newConnectionToken, startOpenVscode, workspaceUrl } from "./vscode.ts";

export interface Workspace {
  readonly sandboxId: string;
  /** Opens VS Code in the browser on the repo folder. Holds the connection token: treat as a secret. */
  readonly url: string;
}

export interface CreateWorkspaceOptions {
  /** A snapshot from prepareSnapshot(). Without it, everything is installed from scratch. */
  readonly snapshotId?: string;
}

/**
 * Creates a candidate sandbox with the challenge repo and VS Code in the browser.
 * Stops the sandbox again if any step fails.
 */
export async function createWorkspace(options: CreateWorkspaceOptions = {}): Promise<Workspace> {
  const { snapshotId } = options;
  const sandbox: Sandbox = snapshotId
    ? await bootSandboxFromSnapshot(snapshotId, SANDBOX_TIMEOUT_MS)
    : await bootFreshSandbox(SANDBOX_TIMEOUT_MS);

  try {
    if (!snapshotId) await provisionWorkspace(sandbox);
    const token = newConnectionToken();
    await startOpenVscode(sandbox, token);
    return { sandboxId: sandbox.name, url: workspaceUrl(sandbox, token) };
  } catch (error: unknown) {
    return stopAfterFailure(sandbox, error);
  }
}
