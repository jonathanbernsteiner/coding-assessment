/**
 * The challenge catalog every page and service reads: the stored records (store), seeded from
 * challenges/<id>/challenge.json the first time an id is read. The registry decides which ids exist.
 */
import type { StorageConfig } from "../config.ts";
import { createServiceClient } from "../storage/supabase/client.ts";
import { createJsonFileChallengeRepository } from "./json-file-repository.ts";
import { CHALLENGE_SEEDS, challengeById, choicesOf, isKnownChallenge, REGISTERED_CHALLENGE_IDS, UnknownChallengeError } from "./registry.ts";
import type { ChallengeRepository } from "./repository.ts";
import type { Challenge, ChallengeChoice } from "./schema.ts";
import { createSupabaseChallengeRepository } from "./supabase-repository.ts";

export interface ChallengeCatalog {
  /** The record of a registered id, seeded on first read. Throws UnknownChallengeError for any other id. */
  get(id: string): Promise<Challenge>;
  /** Every registered challenge, in registry order. */
  list(): Promise<readonly Challenge[]>;
  /** Id and title of every challenge, the default first. */
  choices(): Promise<readonly ChallengeChoice[]>;
  /** Replaces the record while its version still equals expectedVersion. False when someone saved first. */
  save(next: Challenge, expectedVersion: number): Promise<boolean>;
}

export function createChallengeCatalog(repo: ChallengeRepository): ChallengeCatalog {
  async function get(id: string): Promise<Challenge> {
    if (!isKnownChallenge(id)) throw new UnknownChallengeError(`Unknown challenge "${id}"`);
    const stored = await repo.get(id);
    if (stored !== null) return stored;
    const seed = challengeById(CHALLENGE_SEEDS, id);
    if (await repo.save(seed, null)) return seed;
    // Another request seeded it first: its row is the truth now.
    const seeded = await repo.get(id);
    if (seeded === null) throw new Error(`Challenge "${id}" could not be seeded`);
    return seeded;
  }
  const list = () => Promise.all(REGISTERED_CHALLENGE_IDS.map(get));
  return {
    get,
    list,
    choices: async () => choicesOf(await list()),
    save: (next, expectedVersion) => repo.save(next, expectedVersion),
  };
}

/** The catalog next to the invites: files under DATA_DIR locally, the `challenges` table when hosted. */
export function createChallengeStore(storage: StorageConfig): ChallengeCatalog {
  if (storage.backend === "local") return createChallengeCatalog(createJsonFileChallengeRepository(storage.dataDir));
  const options = { url: storage.url, serviceRoleKey: storage.serviceRoleKey };
  return createChallengeCatalog(createSupabaseChallengeRepository(createServiceClient(options), options));
}
