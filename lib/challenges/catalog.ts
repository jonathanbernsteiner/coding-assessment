/** The Challenges pages as plain data: paths, tabs and the cards (configuration.ts holds the Configuration tab). Pure. */
import { isListed } from "../admin/find.ts";
import type { Invite } from "../invite/schema.ts";
import { formatTimeLimit, MINUTE_MS } from "../invite/timer.ts";
import { findRoleByTitle, type Role, ROLE_SEEDS, rolePath, ROLES_PATH } from "./roles.ts";
import { type Challenge, isArchived } from "./schema.ts";
import { plural } from "../format/plural.ts";

/** The list's path: code, tables and storage keep "challenge". */
export const CHALLENGES_PATH = "/r/assessments";
/** "+" on the list: the upload page. */
export const NEW_CHALLENGE_PATH = `${CHALLENGES_PATH}/new`;

/** An assessment's tabs: the starter code, test runs, setup, candidates. */
export const CHALLENGE_TABS = ["overview", "try-it-out", "configuration", "submissions"] as const;
export type ChallengeTab = (typeof CHALLENGE_TABS)[number];

export function challengeTabOf(raw: unknown): ChallengeTab {
  return CHALLENGE_TABS.find((tab) => tab === raw) ?? "overview";
}

export function challengePath(id: string, tab: ChallengeTab = "overview"): string {
  return tab === "overview" ? `${CHALLENGES_PATH}/${id}` : `${CHALLENGES_PATH}/${id}?tab=${tab}`;
}

/** Download zip: the starter as a file (app/r/assessments/[id]/starter/route.ts). */
export const starterDownloadPath = (id: string) => `${CHALLENGES_PATH}/${id}/starter`;

/** The Overview tab with one starter file open. */
export function starterFilePath(id: string, file: string): string {
  return `${CHALLENGES_PATH}/${id}?file=${encodeURIComponent(file)}`;
}

/**
 * Where a challenge stands: Live takes invites, Draft has no
 * walkthrough question yet (a fresh upload), Archived is off every list until unarchived.
 */
export const CHALLENGE_STATES = ["live", "draft", "archived"] as const;
export type ChallengeState = (typeof CHALLENGE_STATES)[number];
const CHALLENGE_STATE_LABELS: Readonly<Record<ChallengeState, string>> = { live: "Live", draft: "Draft", archived: "Archived" };

export function challengeStateOf(challenge: Pick<Challenge, "archivedAt" | "questions">): ChallengeState {
  if (isArchived(challenge)) return "archived";
  return challenge.questions.length === 0 ? "draft" : "live";
}

export interface ChallengeCard {
  readonly id: string;
  readonly title: string;
  readonly role: string;
  /** The role's page, where its candidates board is. */
  readonly roleHref: string;
  readonly team: string;
  readonly timeLimit: string;
  readonly state: ChallengeState;
  /** "Live", "Draft" or "Archived" */
  readonly status: string;
  /** Candidates invited to it and still listed: test runs and removed candidates do not count. */
  readonly inviteCount: number;
  /** "2 candidates": the count with its word, never a bare number. */
  readonly candidates: string;
  /** "7 questions" */
  readonly questions: string;
  /** "Oct 1, 2026" */
  readonly createdOn: string;
  readonly href: string;
  /** The record's version, for Rename and Archive (compare and set). */
  readonly version: number;
  readonly isArchived: boolean;
}

/** "30 min": the folder's own limit (env overrides only shorten Preview clocks). */
const timeLimitOf = (challenge: Pick<Challenge, "timeLimitMinutes">) => formatTimeLimit(challenge.timeLimitMinutes * MINUTE_MS);

const CREATED_ON_FORMAT = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/** "2026-10-01": "Oct 1, 2026". */
export function formatCreatedOn(isoDate: string): string {
  return CREATED_ON_FORMAT.format(new Date(`${isoDate}T00:00:00Z`));
}

/** Without its role (a seed list that no longer names it): no team, the link goes to the roles list. */
function cardOf(challenge: Challenge, role: Role | null, inviteCount: number): ChallengeCard {
  const state = challengeStateOf(challenge);
  return {
    id: challenge.id,
    title: challenge.title,
    role: challenge.role,
    roleHref: role === null ? ROLES_PATH : rolePath(role.id),
    team: role?.team ?? "",
    timeLimit: timeLimitOf(challenge),
    state,
    status: CHALLENGE_STATE_LABELS[state],
    inviteCount,
    candidates: plural(inviteCount, "candidate"),
    questions: plural(challenge.questions.length, "question"),
    createdOn: formatCreatedOn(challenge.createdOn),
    href: challengePath(challenge.id),
    version: challenge.version,
    isArchived: isArchived(challenge),
  };
}

/** The list's search: title, role or team, any case. */
export function matchesCardSearch(card: Pick<ChallengeCard, "title" | "role" | "team">, query: string): boolean {
  const needle = query.trim().toLowerCase();
  return needle === "" || [card.title, card.role, card.team].some((text) => text.toLowerCase().includes(needle));
}

/**
 * Whether a candidate was ever invited to (or uploaded for) this challenge, removed and withdrawn ones
 * included; test runs do not count. The Configuration form then needs its questions (challengeFormSchemaFor).
 */
export const hasCandidateInvites = (invites: readonly Invite[], challengeId: string): boolean => invites.some((invite) => invite.challengeId === challengeId && !invite.isTest);

/** One card per challenge, in registry order, with its role's team and its number of listed invites. */
export function challengeCards(challenges: readonly Challenge[], invites: readonly Invite[], roles: readonly Role[] = ROLE_SEEDS): readonly ChallengeCard[] {
  const listed = invites.filter(isListed);
  return challenges.map((challenge) => {
    const inviteCount = listed.filter((invite) => invite.challengeId === challenge.id).length;
    return cardOf(challenge, findRoleByTitle(roles, challenge.role), inviteCount);
  });
}
