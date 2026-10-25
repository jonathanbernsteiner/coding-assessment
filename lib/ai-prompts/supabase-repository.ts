import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { logError } from "../log.ts";
import { checkedToken } from "../storage/checked-token.ts";
import { supabaseError, type SupabaseOptions, tableName } from "../storage/supabase/client.ts";
import type { AiPromptsRepository } from "./repository.ts";
import { type AiPromptsRecord, aiPromptsRecordSchema } from "./schema.ts";

const rowSchema = z.object({ data: z.unknown() });
/** Postgres: relation does not exist. PostgREST: table not in its schema cache. Both mean the migration is not applied yet. */
const MISSING_TABLE_CODES: ReadonlySet<string> = new Set(["42P01", "PGRST205"]);

const isMissingTable = (error: { readonly code?: string }) => error.code !== undefined && MISSING_TABLE_CODES.has(error.code);

/**
 * AI prompt records in Postgres, one row per invite (supabase/migrations/..._ai_prompts.sql). reads then log
 * it and show the empty state, a save fails (the submit logs it and goes on).
 */
export function createSupabaseAiPromptsRepository(client: SupabaseClient, options: SupabaseOptions): AiPromptsRepository {
  const table = tableName(options, "ai_prompts");

  return {
    async get(token) {
      const { data, error } = await client.from(table).select("data").eq("token", checkedToken(token)).maybeSingle();
      if (error !== null && isMissingTable(error)) {
        logError(`Read AI prompts: the ${table} table is missing (apply the ai_prompts migration)`, error);
        return null;
      }
      if (error !== null) throw supabaseError("Read AI prompts", error);
      return data === null ? null : aiPromptsRecordSchema.parse(rowSchema.parse(data).data);
    },
    async save(record) {
      const valid: AiPromptsRecord = aiPromptsRecordSchema.parse(record);
      const row = { token: checkedToken(valid.token), data: valid, updated_at: new Date().toISOString() };
      const { error } = await client.from(table).upsert(row, { onConflict: "token" });
      if (error !== null) throw supabaseError("Save AI prompts", error);
    },
    async delete(token) {
      const { error } = await client.from(table).delete().eq("token", checkedToken(token));
      if (error !== null && isMissingTable(error)) return;
      if (error !== null) throw supabaseError("Delete AI prompts", error);
    },
  };
}
