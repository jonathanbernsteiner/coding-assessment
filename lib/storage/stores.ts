import type { ArtifactStore } from "./artifact-store.ts";
import type { InviteRepository } from "./invite-repository.ts";
import { createJsonFileInviteRepository } from "./json-file-invite-repository.ts";
import { createLocalArtifactStore } from "./local-artifact-store.ts";
import { createLocalRecordingStore } from "./local-recording-store.ts";
import type { RecordingStore } from "./recording-store.ts";

export interface Stores {
  readonly invites: InviteRepository;
  readonly artifacts: ArtifactStore;
  readonly recordings: RecordingStore;
}

/**
 * Local dev storage under one folder.
 *
 * Seam for hosting: add a createRedisInviteRepository() (Upstash Redis, save() as a
 * WATCH/MULTI or Lua compare-and-set on the version, a set per status for listByStatus),
 * a blob-backed ArtifactStore and a Vercel Blob RecordingStore (layout in recording-store.ts),
 * then pick them here from the environment.
 * Nothing outside lib/storage needs to change.
 */
export function createLocalStores(dataDir: string): Stores {
  return {
    invites: createJsonFileInviteRepository(dataDir),
    artifacts: createLocalArtifactStore(dataDir),
    recordings: createLocalRecordingStore(dataDir),
  };
}
