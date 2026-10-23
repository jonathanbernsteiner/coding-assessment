import { collectWork, type CollectedWork, WorkspaceGoneError } from "../workspace/collect.ts";
import { createWorkspace, type Workspace } from "../workspace/create.ts";
import { stopWorkspace } from "../workspace/stop.ts";

export { type CollectedWork, WorkspaceGoneError };

/** The sandbox calls the services need. Tests swap in a fake; the app uses the Vercel Sandbox one. */
export interface WorkspaceGateway {
  create(): Promise<Workspace>;
  /** Throws WorkspaceGoneError when the sandbox no longer runs. */
  collect(sandboxId: string): Promise<CollectedWork>;
  stop(sandboxId: string): Promise<void>;
}

export interface SandboxGatewayOptions {
  /** Boot from a prepared snapshot (seconds) instead of installing everything (minutes). */
  readonly snapshotId?: string;
}

export function createSandboxGateway(options: SandboxGatewayOptions = {}): WorkspaceGateway {
  return {
    create: () => createWorkspace({ snapshotId: options.snapshotId }),
    collect: collectWork,
    stop: stopWorkspace,
  };
}
