import type { TeamTrigger } from "../notifications/events.ts";
import type { ArtifactStore } from "../storage/artifact-store.ts";
import type { InviteRepository } from "../storage/invite-repository.ts";
import type { MediaStore } from "../storage/media-store.ts";
import type { RecordingStore } from "../storage/recording-store.ts";
import type { WorkspaceGateway } from "../workspace-gateway.ts";

/** Everything the services touch, passed in so tests can use fakes and a fixed clock. */
export interface Deps {
  readonly invites: InviteRepository;
  readonly artifacts: ArtifactStore;
  readonly recordings: RecordingStore;
  readonly media: MediaStore;
  readonly workspaces: WorkspaceGateway;
  readonly now: () => Date;
  /** The assessment clock of a challenge (its own limit, or the shorter one env sets). */
  readonly timeLimitMsOf: (challengeId: string) => number;
  /** Told once when an invite is saved as submitted or its walkthrough as done (team notifications). Never throws. */
  readonly notify?: (trigger: TeamTrigger) => void;
}
