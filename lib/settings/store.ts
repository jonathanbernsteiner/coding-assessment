import type { StorageConfig } from "../config.ts";
import { createServiceClient } from "../storage/supabase/client.ts";
import { createJsonFileSettingsRepository } from "./json-file-repository.ts";
import type { SettingsRepository } from "./repository.ts";
import { createSupabaseSettingsRepository } from "./supabase-repository.ts";

/** Settings next to the invites: files under DATA_DIR locally, the `settings` table when hosted. */
export function createSettingsRepository(storage: StorageConfig): SettingsRepository {
  if (storage.backend === "local") return createJsonFileSettingsRepository(storage.dataDir);
  const options = { url: storage.url, serviceRoleKey: storage.serviceRoleKey };
  return createSupabaseSettingsRepository(createServiceClient(options), options);
}
