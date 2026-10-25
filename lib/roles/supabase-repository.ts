import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { logError } from "../log.ts";
import { isUniqueViolation, supabaseError, type SupabaseOptions, tableName } from "../storage/supabase/client.ts";
import type { RoleRepository } from "./repository.ts";
import { type Role, roleIdSchema, roleSchema } from "./schema.ts";

const PAGE_SIZE = 1_000;

/** A row of the `roles` table (supabase/migrations/20261025040000_roles.sql, locations from 20261026060000_role_locations.sql). */
const rowSchema = z.object({
  id: z.string(),
  title: z.string(),
  team: z.string(),
  location: z.string(),
  /** Null on a row written by the code from before several locations: it reads as [location]. */
  locations: z.array(z.string()).nullable(),
  employment_type: z.string(),
  is_open: z.boolean(),
  created_at: z.string(),
  updated_at: z.string(),
  version: z.number(),
});

const ROW_COLUMNS = "id, title, team, location, locations, employment_type, is_open, created_at, updated_at, version";

function roleOfRow(raw: unknown): Role {
  const row = rowSchema.parse(raw);
  return roleSchema.parse({
    id: row.id,
    title: row.title,
    team: row.team,
    location: row.location,
    locations: row.locations ?? [row.location],
    employmentType: row.employment_type,
    isOpen: row.is_open,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
    version: row.version,
  });
}

function rowOf(role: Role) {
  return {
    id: role.id,
    title: role.title,
    team: role.team,
    location: role.location,
    locations: role.locations,
    employment_type: role.employmentType,
    is_open: role.isOpen,
    created_at: role.createdAt,
    updated_at: role.updatedAt,
    version: role.version,
  };
}

/** One broken row must not hide every other role. */
function parseForListing(raw: unknown): Role | null {
  try {
    return roleOfRow(raw);
  } catch (error: unknown) {
    logError("Skip unreadable role row", error);
    return null;
  }
}

/** Role records in Postgres, keyed by id; a change is one UPDATE ... WHERE version = $expected. */
export function createSupabaseRoleRepository(client: SupabaseClient, options: SupabaseOptions): RoleRepository {
  const table = tableName(options, "roles");

  async function listPage(from: number): Promise<readonly Role[]> {
    const { data, error } = await client.from(table).select(ROW_COLUMNS).order("id").range(from, from + PAGE_SIZE - 1);
    if (error !== null) throw supabaseError("List roles", error);
    const page = data.map(parseForListing).filter((role): role is Role => role !== null);
    return data.length < PAGE_SIZE ? page : [...page, ...(await listPage(from + PAGE_SIZE))];
  }

  async function create(role: Role): Promise<boolean> {
    const { error } = await client.from(table).insert(rowOf(role));
    if (isUniqueViolation(error)) return false;
    if (error !== null) throw supabaseError("Create role", error);
    return true;
  }

  async function replace(role: Role, expectedVersion: number): Promise<boolean> {
    const { data, error } = await client.from(table).update(rowOf(role)).eq("id", role.id).eq("version", expectedVersion).select("id");
    if (error !== null) throw supabaseError("Save role", error);
    return data.length === 1;
  }

  return {
    async get(id) {
      const { data, error } = await client.from(table).select(ROW_COLUMNS).eq("id", roleIdSchema.parse(id)).maybeSingle();
      if (error !== null) throw supabaseError("Read role", error);
      return data === null ? null : roleOfRow(data);
    },
    list: () => listPage(0),
    save(role, expectedVersion) {
      const valid = roleSchema.parse(role);
      return expectedVersion === null ? create(valid) : replace(valid, expectedVersion);
    },
    async delete(id, expectedVersion) {
      const { data, error } = await client.from(table).delete().eq("id", roleIdSchema.parse(id)).eq("version", expectedVersion).select("id");
      if (error !== null) throw supabaseError("Delete role", error);
      return data.length === 1;
    },
  };
}
