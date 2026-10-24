/** The arguments of `pnpm invite`: name, email and an optional challenge (the default when left out). */
import { parseArgs } from "node:util";
import { CHALLENGE_SEEDS, choicesOf, DEFAULT_CHALLENGE_ID, isKnownChallenge } from "../lib/challenges/registry.ts";

export const INVITE_USAGE = 'Usage: pnpm invite "<name>" <email> [--challenge <id>]';

export interface InviteArgs {
  readonly name: string;
  readonly email: string;
  readonly challengeId: string;
}

/** Throws with the usage line, or with the known ids when the challenge is not one of them. */
export function parseInviteArgs(argv: readonly string[]): InviteArgs {
  const { values, positionals } = parseArgs({
    args: [...argv],
    options: { challenge: { type: "string", default: DEFAULT_CHALLENGE_ID } },
    allowPositionals: true,
    strict: true,
  });
  if (positionals.length !== 2) throw new Error(INVITE_USAGE);
  const [name, email] = positionals;
  const challengeId = values.challenge;
  if (!isKnownChallenge(challengeId)) {
    const known = choicesOf(CHALLENGE_SEEDS).map((choice) => choice.id).join(", ");
    throw new Error(`Unknown challenge "${challengeId}". Known: ${known}.\n${INVITE_USAGE}`);
  }
  return { name, email, challengeId };
}
