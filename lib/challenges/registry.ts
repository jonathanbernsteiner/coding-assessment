/**
 * The challenges this app knows: the ids registered in challenges/index.ts with their seeds
 * (challenges/<id>/challenge.json), parsed once at startup. The stored records (store.ts) are the
 * truth once seeded; the seeds decide which ids exist. Pure: no Node imports, safe anywhere.
 */
import { DEFAULT_CHALLENGE_ID, REGISTERED_CHALLENGES, type RegisteredChallenge } from "../../challenges/index.ts";
import { type Challenge, type ChallengeChoice, challengeSchema, challengeSettingsSchema, isArchived } from "./schema.ts";

export { DEFAULT_CHALLENGE_ID };

/** An invite or a form names a challenge this app does not have. */
export class UnknownChallengeError extends Error {
  name = "UnknownChallengeError";
}

/** The seed's first version; its updatedAt is the day it was written. */
const SEED_VERSION = 1;
const seedUpdatedAt = (createdOn: string) => `${createdOn}T00:00:00.000Z`;

function parseOne({ folder, settings }: RegisteredChallenge): Challenge {
  const parsed = challengeSettingsSchema.safeParse(settings);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((issue) => `${issue.path.join(".") || "settings"}: ${issue.message}`);
    throw new Error(`challenges/${folder}/challenge.json is invalid: ${problems.join("; ")}`);
  }
  if (parsed.data.id !== folder) throw new Error(`challenges/${folder}/challenge.json has id "${parsed.data.id}"; it must match its folder`);
  // The lifecycle fields take their defaults: the snapshot job builds the seed's image too.
  return challengeSchema.parse({ ...parsed.data, version: SEED_VERSION, updatedAt: seedUpdatedAt(parsed.data.createdOn) });
}

/**
 * Validates every registered seed and the default. Throws, naming the file, on the first broken
 * one, a repeated id or a default that is not registered: the app does not start half set up.
 */
export function parseChallenges(registered: readonly RegisteredChallenge[], defaultId: string): readonly Challenge[] {
  const challenges = registered.map(parseOne);
  const ids = challenges.map((challenge) => challenge.id);
  const repeated = ids.find((id, index) => ids.indexOf(id) !== index);
  if (repeated !== undefined) throw new Error(`Challenge id "${repeated}" is registered twice in challenges/index.ts`);
  if (!ids.includes(defaultId)) throw new Error(`The default challenge "${defaultId}" is not registered in challenges/index.ts`);
  return challenges;
}

/** Every registered seed, in registry order. */
export const CHALLENGE_SEEDS: readonly Challenge[] = parseChallenges(REGISTERED_CHALLENGES, DEFAULT_CHALLENGE_ID);

export const REGISTERED_CHALLENGE_IDS: readonly string[] = CHALLENGE_SEEDS.map((challenge) => challenge.id);

export function isKnownChallenge(id: string): boolean {
  return REGISTERED_CHALLENGE_IDS.includes(id);
}

/** The challenge with this id in a loaded list. Throws UnknownChallengeError for an id this app does not have. */
export function challengeById(challenges: readonly Challenge[], id: string): Challenge {
  const found = challenges.find((challenge) => challenge.id === id);
  if (found === undefined) throw new UnknownChallengeError(`Unknown challenge "${id}"`);
  return found;
}

/** The seed of a registered challenge: what the record starts as. Throws UnknownChallengeError. */
export function seedOf(id: string): Challenge {
  return challengeById(CHALLENGE_SEEDS, id);
}

/** Id and title of every challenge still taking invites (archived ones left out), the default first: what the invite dialog and CLI offer. */
export function choicesOf(challenges: readonly Challenge[]): readonly ChallengeChoice[] {
  const open = challenges.filter((challenge) => !isArchived(challenge));
  const isDefault = (challenge: Challenge) => challenge.id === DEFAULT_CHALLENGE_ID;
  return [...open.filter(isDefault), ...open.filter((challenge) => !isDefault(challenge))].map(({ id, title }) => ({ id, title }));
}
