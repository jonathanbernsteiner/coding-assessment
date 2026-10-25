import type { Challenge } from "./challenges/schema.ts";
import { DISK_STARTER_SOURCE, type StarterSource } from "./challenges/starter-source.ts";
import { snapshotIdFor } from "./services/snapshot-gateway.ts";
import { authorizeKey } from "../workspace/ssh/authorize.ts";
import { captureWorkspace, type WorkspaceCapture } from "../workspace/capture.ts";
import { collectWork, type CollectedWork, WorkspaceGoneError } from "../workspace/collect.ts";
import { createWorkspace, type Workspace } from "../workspace/create.ts";
import { keepWorkspaceAlive } from "../workspace/keep-alive.ts";
import { stopWorkspace } from "../workspace/stop.ts";

export { type CollectedWork, type WorkspaceCapture, WorkspaceGoneError };

/** The sandbox calls the services need. Tests swap in a fake; the app uses the Vercel Sandbox one. */
export interface WorkspaceGateway {
  /** A workspace with the challenge's starter repo, from its snapshot when it has one. */
  create(challenge: Challenge): Promise<Workspace>;
  /** Reads the challenge's repo out. Throws WorkspaceGoneError when the sandbox no longer runs. */
  collect(sandboxId: string, challenge: Challenge): Promise<CollectedWork>;
  stop(sandboxId: string): Promise<void>;
  /** Makes a running sandbox stop no earlier than `until`. Throws WorkspaceGoneError when it no longer runs. */
  keepAlive(sandboxId: string, until: Date): Promise<void>;
  /** Lets an SSH public key ("ssh-ed25519 AAAA…", already validated) log in. */
  authorizeKey(sandboxId: string, publicKey: string): Promise<void>;
  /** Live activity's read of a running workspace (workspace/capture.ts). Throws WorkspaceGoneError when it no longer runs. */
  capture(sandboxId: string, challenge: Challenge): Promise<WorkspaceCapture>;
}

export interface SandboxGatewayOptions {
  /** The env's snapshot per challenge id (WORKSPACE_SNAPSHOT_ID_<ID>): the fallback while the challenge row has none. */
  readonly snapshotIds?: Readonly<Record<string, string>>;
  /** Where starter files come from for a boot without a snapshot; the repo folder by default (uploaded challenges need the artifact store). */
  readonly starter?: StarterSource;
}

/** Boots from the row's snapshot (built by the snapshot job), else the env's; a challenge without either installs everything (minutes). */
export function createSandboxGateway(options: SandboxGatewayOptions = {}): WorkspaceGateway {
  return {
    create: (challenge) => createWorkspace({ challenge, snapshotId: snapshotIdFor(challenge, options.snapshotIds), starter: options.starter ?? DISK_STARTER_SOURCE }),
    collect: collectWork,
    stop: stopWorkspace,
    keepAlive: keepWorkspaceAlive,
    authorizeKey,
    capture: (sandboxId, challenge) => captureWorkspace(sandboxId, challenge.id),
  };
}
