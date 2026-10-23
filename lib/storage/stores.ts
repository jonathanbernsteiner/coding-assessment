import type { ArtifactStore } from "./artifact-store.ts";
import type { InviteRepository } from "./invite-repository.ts";
import { createJsonFileInviteRepository } from "./json-file-invite-repository.ts";
import { createLocalArtifactStore } from "./local-artifact-store.ts";

export interface Stores {
  readonly invites: InviteRepository;
  readonly artifacts: ArtifactStore;
}

/**
 * Local dev storage under one folder.
 *
 * Seam for hosting: add a createRedisInviteRepository() (Upstash Redis, save() as a
 * WATCH/MULTI or Lua compare-and-set on the version, a set per status for listByStatus)
 * and a blob-backed ArtifactStore, then pick them here from the environment.
 * Nothing outside lib/storage needs to change.
 */
export function createLocalStores(dataDir: string): Stores {
  return {
    invites: createJsonFileInviteRepository(dataDir),
    artifacts: createLocalArtifactStore(dataDir),
  };
}
