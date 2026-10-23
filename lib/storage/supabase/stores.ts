import type { Stores } from "../stores.ts";
import { createBucket } from "./bucket.ts";
import { createServiceClient, type SupabaseOptions } from "./client.ts";
import { createSupabaseArtifactStore, createSupabaseMediaStore, createSupabaseRecordingStore } from "./file-stores.ts";
import { createSupabaseInviteRepository } from "./invite-repository.ts";
import { createSupabaseTranscriptRepository } from "./transcript-repository.ts";

/** Hosted storage: invites and transcripts in Postgres, every file in the private bucket. */
export function createSupabaseStores(options: SupabaseOptions): Stores {
  const client = createServiceClient(options);
  const bucket = createBucket(client, options);
  return {
    invites: createSupabaseInviteRepository(client, options),
    artifacts: createSupabaseArtifactStore(bucket),
    recordings: createSupabaseRecordingStore(bucket),
    transcripts: createSupabaseTranscriptRepository(client, options),
    media: createSupabaseMediaStore(bucket),
  };
}
