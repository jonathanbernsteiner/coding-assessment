import { createChallengeStore, type ChallengeCatalog } from "../challenges/store.ts";
import { createJsonFileAiPromptsRepository } from "../ai-prompts/json-file-repository.ts";
import type { AiPromptsRepository } from "../ai-prompts/repository.ts";
import type { StorageConfig } from "../config.ts";
import type { Actor } from "../history/actor.ts";
import { createRoleStore, type RoleCatalog } from "../roles/store.ts";
import { withHistory } from "../history/logging.ts";
import type { ArtifactStore } from "./artifact-store.ts";
import type { EventRepository } from "./event-repository.ts";
import type { InviteRepository } from "./invite-repository.ts";
import type { DecisionRepository } from "./decision-repository.ts";
import { createJsonFileDecisionRepository } from "./json-file-decision-repository.ts";
import { createJsonFileEventRepository } from "./json-file-event-repository.ts";
import { createJsonFileInviteRepository } from "./json-file-invite-repository.ts";
import { createLocalArtifactStore } from "./local-artifact-store.ts";
import { createJsonFileTranscriptRepository } from "./json-file-transcript-repository.ts";
import { createJsonFileVerdictRepository } from "./json-file-verdict-repository.ts";
import { createLocalMediaStore } from "./local-media-store.ts";
import { createLocalRecordingStore } from "./local-recording-store.ts";
import type { MediaStore } from "./media-store.ts";
import type { RecordingStore } from "./recording-store.ts";
import { createSupabaseStores } from "./supabase/stores.ts";
import type { TranscriptRepository } from "./transcript-repository.ts";
import type { VerdictRepository } from "./verdict-repository.ts";

export interface Stores {
  readonly invites: InviteRepository;
  readonly artifacts: ArtifactStore;
  readonly recordings: RecordingStore;
  readonly transcripts: TranscriptRepository;
  /** Answer clips cut from the recordings for the review page. */
  readonly media: MediaStore;
  /** The candidate history. Saves through `invites` and `transcripts` append to it by themselves. */
  readonly events: EventRepository;
  readonly verdicts: VerdictRepository;
  /** The team's Pending / Advance / Reject per submission. */
  readonly decisions: DecisionRepository;
  /** The challenge settings, seeded from challenges/<id>/challenge.json and edited in the app. */
  readonly challenges: ChallengeCatalog;
  /** The roles, seeded from challenges/roles.json and added to or edited in the app. */
  readonly roles: RoleCatalog;
  /** The AI conversations of each submission, for the review page's AI chats tab. */
  readonly aiPrompts: AiPromptsRepository;
}

/**
 * Local dev storage under one folder. The default for dev, tests and scripts. `actor` is who acts in
 * this request (a team member on the company side; null for candidates, crons and scripts).
 */
export function createLocalStores(dataDir: string, actor: Actor | null = null): Stores {
  const stores = {
    invites: createJsonFileInviteRepository(dataDir),
    artifacts: createLocalArtifactStore(dataDir),
    recordings: createLocalRecordingStore(dataDir),
    transcripts: createJsonFileTranscriptRepository(dataDir),
    media: createLocalMediaStore(dataDir),
    events: createJsonFileEventRepository(dataDir),
    verdicts: createJsonFileVerdictRepository(dataDir),
    decisions: createJsonFileDecisionRepository(dataDir),
    challenges: createChallengeStore({ backend: "local", dataDir }),
    roles: createRoleStore({ backend: "local", dataDir }),
    aiPrompts: createJsonFileAiPromptsRepository(dataDir),
  };
  return withHistory(stores, actor);
}

/** The stores STORAGE_BACKEND picks: local files, or Supabase when hosted (see lib/config.ts). */
export function createStores(storage: StorageConfig, actor: Actor | null = null): Stores {
  if (storage.backend === "local") return createLocalStores(storage.dataDir, actor);
  return createSupabaseStores({ url: storage.url, serviceRoleKey: storage.serviceRoleKey, bucket: storage.bucket }, actor);
}
