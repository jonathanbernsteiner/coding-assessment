import type { StorageConfig } from "../config.ts";
import type { ArtifactStore } from "./artifact-store.ts";
import type { InviteRepository } from "./invite-repository.ts";
import { createJsonFileInviteRepository } from "./json-file-invite-repository.ts";
import { createLocalArtifactStore } from "./local-artifact-store.ts";
import { createJsonFileTranscriptRepository } from "./json-file-transcript-repository.ts";
import { createLocalMediaStore } from "./local-media-store.ts";
import { createLocalRecordingStore } from "./local-recording-store.ts";
import type { MediaStore } from "./media-store.ts";
import type { RecordingStore } from "./recording-store.ts";
import { createSupabaseStores } from "./supabase/stores.ts";
import type { TranscriptRepository } from "./transcript-repository.ts";

export interface Stores {
  readonly invites: InviteRepository;
  readonly artifacts: ArtifactStore;
  readonly recordings: RecordingStore;
  readonly transcripts: TranscriptRepository;
  /** Answer clips cut from the recordings for the review page. */
  readonly media: MediaStore;
}

/** Local dev storage under one folder. The default for dev, tests and scripts. */
export function createLocalStores(dataDir: string): Stores {
  return {
    invites: createJsonFileInviteRepository(dataDir),
    artifacts: createLocalArtifactStore(dataDir),
    recordings: createLocalRecordingStore(dataDir),
    transcripts: createJsonFileTranscriptRepository(dataDir),
    media: createLocalMediaStore(dataDir),
  };
}

/** The stores STORAGE_BACKEND picks: local files, or Supabase when hosted (see lib/config.ts). */
export function createStores(storage: StorageConfig): Stores {
  if (storage.backend === "local") return createLocalStores(storage.dataDir);
  return createSupabaseStores({ url: storage.url, serviceRoleKey: storage.serviceRoleKey });
}
