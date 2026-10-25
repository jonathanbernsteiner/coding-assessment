import type { Challenge } from "../challenges/schema.ts";
import type { ChallengeCatalog } from "../challenges/store.ts";
import type { AiPromptsRepository } from "../ai-prompts/repository.ts";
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
  /** The challenge settings as stored (seeded from challenges/<id>/challenge.json). */
  readonly challenges: ChallengeCatalog;
  readonly aiPrompts: AiPromptsRepository;
  readonly workspaces: WorkspaceGateway;
  readonly now: () => Date;
  /** The assessment clock of a challenge (its own limit, or the shorter one env sets). */
  readonly timeLimitMsOf: (challenge: Pick<Challenge, "timeLimitMinutes">) => number;
  /** Told once when an invite is saved as submitted or its walkthrough as done (team notifications). Never throws. */
  readonly notify?: (trigger: TeamTrigger) => void;
}
