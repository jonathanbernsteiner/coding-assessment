/**
 * Every challenge folder's settings. A new challenge adds its import and one line below
 * (challenges/README.md); test/challenges.test.ts fails while a folder is missing here.
 */
import library-loans from "./library-loans/challenge.json" with { type: "json" };

export interface RegisteredChallenge {
  /** The folder under challenges/; must equal the settings' id. */
  readonly folder: string;
  /** challenge.json as imported, validated by lib/challenges/registry.ts. */
  readonly settings: unknown;
}

export const REGISTERED_CHALLENGES: readonly RegisteredChallenge[] = [{ folder: "library-loans", settings: library-loans }];

/** Invites made without a choice, and invites stored before there was one, take this challenge. */
export const DEFAULT_CHALLENGE_ID = "library-loans";
