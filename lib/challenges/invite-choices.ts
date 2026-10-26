/**
 * What the one Invite dialog offers: the live challenges of open roles. Live means
 * the challenge has at least one walkthrough question and is not archived; open means its role is not
 * marked as filled. The same rule refuses an invite on the server (lib/services/create-invite.ts). Pure.
 */
import { findRoleByTitle, type Role } from "./roles.ts";
import { DEFAULT_CHALLENGE_ID } from "./registry.ts";
import { type Challenge, type ChallengeChoice, hasQuestions, isArchived } from "./schema.ts";

/** Why a challenge takes no invites, in the words the page and the server use; null when it does. */
export const NOT_LIVE_MESSAGES = {
  archived: "This assessment is archived. Unarchive it on the Assessments list to invite again.",
  noQuestions: "Add at least one question under Setup first.",
} as const;

/** Archived first (it outranks a missing question), then no questions; null for a live challenge. */
export function notLiveReason(challenge: Pick<Challenge, "archivedAt" | "questions">): string | null {
  if (isArchived(challenge)) return NOT_LIVE_MESSAGES.archived;
  return hasQuestions(challenge) ? null : NOT_LIVE_MESSAGES.noQuestions;
}

const isLiveChallenge = (challenge: Pick<Challenge, "archivedAt" | "questions">): boolean => notLiveReason(challenge) === null;


/** A challenge whose role is not in the list (a stale seed) counts as open: only a filled role stops invites. */
const isRoleOpen = (challenge: Pick<Challenge, "role">, roles: readonly Role[]): boolean => findRoleByTitle(roles, challenge.role)?.isOpen ?? true;

/** Every challenge an invite can go to right now, the default first, each with its role for the dialog's hint. */
export function inviteChoicesOf(challenges: readonly Challenge[], roles: readonly Role[]): readonly ChallengeChoice[] {
  const open = challenges.filter((challenge) => isLiveChallenge(challenge) && isRoleOpen(challenge, roles));
  const isDefault = (challenge: Challenge) => challenge.id === DEFAULT_CHALLENGE_ID;
  return [...open.filter(isDefault), ...open.filter((challenge) => !isDefault(challenge))].map(({ id, title, role }) => ({ id, title, role }));
}
