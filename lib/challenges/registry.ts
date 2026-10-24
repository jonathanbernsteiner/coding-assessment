/** The challenges this app runs, parsed once from challenges/index.ts. Pure: no Node imports, safe anywhere. */
import { DEFAULT_CHALLENGE_ID, REGISTERED_CHALLENGES, type RegisteredChallenge } from "../../challenges/index.ts";
import { type Challenge, type ChallengeChoice, challengeSettingsSchema } from "./schema.ts";

export { DEFAULT_CHALLENGE_ID };

/** An invite or a form names a challenge this app does not have. */
export class UnknownChallengeError extends Error {
  name = "UnknownChallengeError";
}

function parseOne({ folder, settings }: RegisteredChallenge): Challenge {
  const parsed = challengeSettingsSchema.safeParse(settings);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((issue) => `${issue.path.join(".") || "settings"}: ${issue.message}`);
    throw new Error(`challenges/${folder}/challenge.json is invalid: ${problems.join("; ")}`);
  }
  if (parsed.data.id !== folder) throw new Error(`challenges/${folder}/challenge.json has id "${parsed.data.id}"; it must match its folder`);
  return parsed.data;
}

/**
 * Validates every registered settings file and the default. Throws, naming the file, on the first
 * broken one, a repeated id or a default that is not registered: the app does not start half set up.
 */
export function parseChallenges(registered: readonly RegisteredChallenge[], defaultId: string): readonly Challenge[] {
  const challenges = registered.map(parseOne);
  const ids = challenges.map((challenge) => challenge.id);
  const repeated = ids.find((id, index) => ids.indexOf(id) !== index);
  if (repeated !== undefined) throw new Error(`Challenge id "${repeated}" is registered twice in challenges/index.ts`);
  if (!ids.includes(defaultId)) throw new Error(`The default challenge "${defaultId}" is not registered in challenges/index.ts`);
  return challenges;
}

export const CHALLENGES: readonly Challenge[] = parseChallenges(REGISTERED_CHALLENGES, DEFAULT_CHALLENGE_ID);

export function isKnownChallenge(id: string): boolean {
  return CHALLENGES.some((challenge) => challenge.id === id);
}

/** The challenge of an invite or a form. Throws UnknownChallengeError for an id this app does not have. */
export function challengeOf(id: string): Challenge {
  const found = CHALLENGES.find((challenge) => challenge.id === id);
  if (found === undefined) throw new UnknownChallengeError(`Unknown challenge "${id}"`);
  return found;
}

/** Id and title of every challenge, the default first: what the invite dialog and CLI offer. */
export function challengeChoices(): readonly ChallengeChoice[] {
  const isDefault = (challenge: Challenge) => challenge.id === DEFAULT_CHALLENGE_ID;
  return [...CHALLENGES.filter(isDefault), ...CHALLENGES.filter((challenge) => !isDefault(challenge))].map(({ id, title }) => ({ id, title }));
}
