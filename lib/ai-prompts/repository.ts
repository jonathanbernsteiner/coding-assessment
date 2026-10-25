import type { AiPromptsRecord } from "./schema.ts";

/**
 * Where the AI prompt records live, one per invite: a JSON file per invite for local dev
 * (json-file-repository.ts), the ai_prompts table when hosted (supabase-repository.ts).
 */
export interface AiPromptsRepository {
  /** Null when nothing is stored, also when the hosted table does not exist yet (logged). */
  get(token: string): Promise<AiPromptsRecord | null>;
  /** Stores the record; a second submit of the same invite replaces the first. */
  save(record: AiPromptsRecord): Promise<void>;
  /** Removes the invite's record. Safe when there is none. */
  delete(token: string): Promise<void>;
}
