/**
 * The challenge catalog every page and service reads: the stored records, seeded from
 * challenges/<id>/challenge.json the first time a registered id is read, plus every challenge
 * uploaded in the app (stored records with no seed). The registry decides which ids have a seed.
 */
import type { StorageConfig } from "../config.ts";
import { createServiceClient } from "../storage/supabase/client.ts";
import { createJsonFileChallengeRepository } from "./json-file-repository.ts";
import { CHALLENGE_SEEDS, challengeById, choicesOf, isKnownChallenge, REGISTERED_CHALLENGE_IDS, UnknownChallengeError } from "./registry.ts";
import type { ChallengeRepository } from "./repository.ts";
import type { Challenge, ChallengeChoice } from "./schema.ts";
import { createSupabaseChallengeRepository } from "./supabase-repository.ts";

export interface ChallengeCatalog {
  /** The record of a registered id (seeded on first read) or an uploaded one. Throws UnknownChallengeError for any other id. */
  get(id: string): Promise<Challenge>;
  /** Null instead of throwing: for pages that answer "not found". */
  find(id: string): Promise<Challenge | null>;
  /** Every challenge: the registered ones in registry order, then the uploaded ones, newest first. Archived ones included. */
  list(): Promise<readonly Challenge[]>;
  /** Id and title of every challenge still taking invites, the default first. */
  choices(): Promise<readonly ChallengeChoice[]>;
  /** Stores an uploaded challenge. False when the id is taken. */
  create(challenge: Challenge): Promise<boolean>;
  /** Replaces the record while its version still equals expectedVersion. False when someone saved first. */
  save(next: Challenge, expectedVersion: number): Promise<boolean>;
  /** Removes a record for good (tests; the app archives). */
  delete(id: string): Promise<void>;
}

const byNewest = (a: Challenge, b: Challenge) => b.createdOn.localeCompare(a.createdOn) || a.id.localeCompare(b.id);

export function createChallengeCatalog(repo: ChallengeRepository): ChallengeCatalog {
  async function find(id: string): Promise<Challenge | null> {
    const stored = await repo.get(id);
    if (stored !== null) return stored;
    if (!isKnownChallenge(id)) return null;
    const seed = challengeById(CHALLENGE_SEEDS, id);
    if (await repo.save(seed, null)) return seed;
    // Another request seeded it first: its row is the truth now.
    return repo.get(id);
  }
  async function get(id: string): Promise<Challenge> {
    const found = await find(id);
    if (found === null) throw new UnknownChallengeError(`Unknown challenge "${id}"`);
    return found;
  }
  /** One read for everything; a registered id with no row yet (a fresh store) is seeded on the way. */
  async function list(): Promise<readonly Challenge[]> {
    const stored = await repo.list();
    const storedIds = new Set(stored.map((challenge) => challenge.id));
    const seeded = await Promise.all(REGISTERED_CHALLENGE_IDS.filter((id) => !storedIds.has(id)).map(get));
    const byId = new Map([...stored, ...seeded].map((challenge) => [challenge.id, challenge]));
    const registered = REGISTERED_CHALLENGE_IDS.flatMap((id) => {
      const challenge = byId.get(id);
      return challenge === undefined ? [] : [challenge];
    });
    const uploaded = stored.filter((challenge) => !isKnownChallenge(challenge.id)).toSorted(byNewest);
    return [...registered, ...uploaded];
  }
  return {
    get,
    find,
    list,
    choices: async () => choicesOf(await list()),
    create: (challenge) => repo.save(challenge, null),
    save: (next, expectedVersion) => repo.save(next, expectedVersion),
    delete: (id) => repo.delete(id),
  };
}

/** The catalog next to the invites: files under DATA_DIR locally, the `challenges` table when hosted. */
export function createChallengeStore(storage: StorageConfig): ChallengeCatalog {
  if (storage.backend === "local") return createChallengeCatalog(createJsonFileChallengeRepository(storage.dataDir));
  const options = { url: storage.url, serviceRoleKey: storage.serviceRoleKey };
  return createChallengeCatalog(createSupabaseChallengeRepository(createServiceClient(options), options));
}
