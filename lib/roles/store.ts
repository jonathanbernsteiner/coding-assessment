/**
 * The roles every page and service reads: the stored records, seeded once from challenges/roles.json
 * (lib/challenges/roles.ts) the first time the store is read while it is empty. From then on the
 * records are the truth: New role adds to them, the Settings tab and Mark as filled change them.
 */
import { ROLE_SEEDS } from "../challenges/roles.ts";
import type { StorageConfig } from "../config.ts";
import { createServiceClient } from "../storage/supabase/client.ts";
import { createJsonFileRoleRepository } from "./json-file-repository.ts";
import type { RoleRepository } from "./repository.ts";
import type { Role } from "./schema.ts";
import { createSupabaseRoleRepository } from "./supabase-repository.ts";
import { ROLE_MESSAGES } from "./texts.ts";

/** A page or a form names a role this app does not have. */
export class UnknownRoleError extends Error {
  name = "UnknownRoleError";
}

export interface RoleCatalog {
  /** The role with this id; null when there is none. */
  find(id: string): Promise<Role | null>;
  /** The role with this id. Throws UnknownRoleError for any other id. */
  get(id: string): Promise<Role>;
  /** Every role, by title. */
  list(): Promise<readonly Role[]>;
  /** Creates the record; false when its id is taken already. */
  create(role: Role): Promise<boolean>;
  /** Replaces the record while its version still equals expectedVersion. False when someone saved first. */
  save(next: Role, expectedVersion: number): Promise<boolean>;
  /** Removes the record while its version still equals expectedVersion. False when someone saved first. */
  delete(id: string, expectedVersion: number): Promise<boolean>;
}

const byTitle = (a: Role, b: Role) => a.title.localeCompare(b.title);

export function createRoleCatalog(repo: RoleRepository, seeds: readonly Role[] = ROLE_SEEDS): RoleCatalog {
  /** The stored roles; an empty store gets the seeds first (a second request seeding at the same time loses harmlessly). */
  async function seeded(): Promise<readonly Role[]> {
    const stored = await repo.list();
    if (stored.length > 0) return stored;
    await Promise.all(seeds.map((seed) => repo.save(seed, null)));
    return repo.list();
  }
  async function find(id: string): Promise<Role | null> {
    return (await seeded()).find((role) => role.id === id) ?? null;
  }
  return {
    find,
    async get(id) {
      const role = await find(id);
      if (role === null) throw new UnknownRoleError(ROLE_MESSAGES.unknown);
      return role;
    },
    list: async () => (await seeded()).toSorted(byTitle),
    create: async (role) => {
      await seeded();
      return repo.save(role, null);
    },
    save: (next, expectedVersion) => repo.save(next, expectedVersion),
    delete: (id, expectedVersion) => repo.delete(id, expectedVersion),
  };
}

/** The roles next to the invites: files under DATA_DIR locally, the `roles` table when hosted. */
export function createRoleStore(storage: StorageConfig): RoleCatalog {
  if (storage.backend === "local") return createRoleCatalog(createJsonFileRoleRepository(storage.dataDir));
  const options = { url: storage.url, serviceRoleKey: storage.serviceRoleKey };
  return createRoleCatalog(createSupabaseRoleRepository(createServiceClient(options), options));
}
