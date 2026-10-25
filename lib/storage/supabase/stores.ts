import { createChallengeCatalog } from "../../challenges/store.ts";
import { createSupabaseChallengeRepository } from "../../challenges/supabase-repository.ts";
import { createSupabaseAiPromptsRepository } from "../../ai-prompts/supabase-repository.ts";
import type { Actor } from "../../history/actor.ts";
import { withHistory } from "../../history/logging.ts";
import { createRoleCatalog } from "../../roles/store.ts";
import { createSupabaseRoleRepository } from "../../roles/supabase-repository.ts";
import type { Stores } from "../stores.ts";
import { createBucket } from "./bucket.ts";
import { createServiceClient, type SupabaseOptions } from "./client.ts";
import { createSupabaseDecisionRepository } from "./decision-repository.ts";
import { createSupabaseEventRepository } from "./event-repository.ts";
import { createSupabaseArtifactStore, createSupabaseMediaStore, createSupabaseRecordingStore } from "./file-stores.ts";
import { createSupabaseInviteRepository } from "./invite-repository.ts";
import { createSupabaseTranscriptRepository } from "./transcript-repository.ts";
import { createSupabaseVerdictRepository } from "./verdict-repository.ts";

/** Hosted storage: invites, transcripts, verdicts, decisions and history in Postgres, every file in the private bucket. */
/** Hosted storage: invites, transcripts, verdicts, AI prompts and history in Postgres, every file in the private bucket. */
export function createSupabaseStores(options: SupabaseOptions, actor: Actor | null = null): Stores {
  const client = createServiceClient(options);
  const bucket = createBucket(client, options);
  const stores = {
    invites: createSupabaseInviteRepository(client, options),
    artifacts: createSupabaseArtifactStore(bucket),
    recordings: createSupabaseRecordingStore(bucket),
    transcripts: createSupabaseTranscriptRepository(client, options),
    media: createSupabaseMediaStore(bucket),
    events: createSupabaseEventRepository(client, options),
    verdicts: createSupabaseVerdictRepository(client, options),
    decisions: createSupabaseDecisionRepository(client, options),
    challenges: createChallengeCatalog(createSupabaseChallengeRepository(client, options)),
    roles: createRoleCatalog(createSupabaseRoleRepository(client, options)),
    aiPrompts: createSupabaseAiPromptsRepository(client, options),
  };
  return withHistory(stores, actor);
}
