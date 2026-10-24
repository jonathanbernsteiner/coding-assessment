import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { supabaseError, type SupabaseOptions, tableName } from "../storage/supabase/client.ts";
import { SETTINGS_KEYS, type SettingsRepository } from "./repository.ts";

const rowSchema = z.object({ data: z.unknown() });
const keySchema = z.enum(SETTINGS_KEYS);

/** Settings in Postgres: one row per key in `settings` (supabase/migrations), service role only. */
export function createSupabaseSettingsRepository(client: SupabaseClient, options: SupabaseOptions): SettingsRepository {
  const table = tableName(options, "settings");
  return {
    async read(key) {
      const { data, error } = await client.from(table).select("data").eq("key", keySchema.parse(key)).maybeSingle();
      if (error !== null) throw supabaseError("Read settings", error);
      return data === null ? null : rowSchema.parse(data).data;
    },
    async write(key, data) {
      const row = { key: keySchema.parse(key), data, updated_at: new Date().toISOString() };
      const { error } = await client.from(table).upsert(row, { onConflict: "key" });
      if (error !== null) throw supabaseError("Save settings", error);
    },
  };
}
