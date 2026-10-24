import type { StorageConfig } from "../../config.ts";
import type { TeamStore } from "../store.ts";
import { createJsonFileTeamStore } from "./json-file.ts";
import { createSupabaseTeamStore } from "./supabase.ts";

/** The team store STORAGE_BACKEND picks, next to the invites (lib/storage/stores.ts). */
export function createTeamStore(storage: StorageConfig): TeamStore {
  if (storage.backend === "local") return createJsonFileTeamStore(storage.dataDir);
  return createSupabaseTeamStore({ url: storage.url, serviceRoleKey: storage.serviceRoleKey });
}
