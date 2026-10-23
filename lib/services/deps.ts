import type { ArtifactStore } from "../storage/artifact-store.ts";
import type { InviteRepository } from "../storage/invite-repository.ts";
import type { WorkspaceGateway } from "../workspace-gateway.ts";

/** Everything the services touch, passed in so tests can use fakes and a fixed clock. */
export interface Deps {
  readonly invites: InviteRepository;
  readonly artifacts: ArtifactStore;
  readonly workspaces: WorkspaceGateway;
  readonly now: () => Date;
  readonly timeLimitMs: number;
}
