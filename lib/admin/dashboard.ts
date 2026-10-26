/**
 * The admin dashboard as plain data: what waits for you, the newest submissions still Review pending (no decision
 * yet), and how many there are; a reviewed submission is done and not listed. The roles card is
 * gone: the roles list and each board carry their counts. Pure.
 */
import { CHALLENGE_SEEDS, challengeById } from "../challenges/registry.ts";
import type { Challenge } from "../challenges/schema.ts";
import type { DecisionKey } from "../decisions/schema.ts";
import { hasStatus, type Invite, type InviteIn } from "../invite/schema.ts";
import { reviewIdFor } from "../review/identity.ts";
import { formatDate } from "../format/dates.ts";
import { DEFAULT_QUERY, reviewLinkOf } from "../submissions/params.ts";
import { NO_DECISIONS } from "./board.ts";
import { decisionOf, listStatusOf } from "./list-status.ts";

export const DASHBOARD_PATH = "/r/dashboard";

/** How many submissions "Waiting for review" lists. */
export const RECENT_SUBMISSIONS_LIMIT = 5;

export interface RecentSubmission {
  readonly reviewId: string;
  readonly name: string;
  readonly assessment: string;
  /** "Oct 23, 2026": the day, as every list shows it. */
  readonly submittedAt: string;
  readonly href: string;
}

export interface AdminDashboard {
  /** The newest submissions still Review pending, up to RECENT_SUBMISSIONS_LIMIT. */
  readonly recent: readonly RecentSubmission[];
  /** Every submission still Review pending (no decision yet), not only the ones listed: the Submissions page's tile counts the same. */
  readonly reviewPending: number;
}

export interface DashboardInput {
  /** Listed invites only (removed, withdrawn and test runs left out by the caller). */
  readonly invites: readonly Invite[];
  readonly now: Date;
  /** The team's decisions by invite token (lib/decisions/service.ts decisionsByToken). */
  readonly decisions?: ReadonlyMap<string, DecisionKey>;
  /** The challenges as stored (lib/challenges/store.ts); the seeds when left out (tests). */
  readonly challenges?: readonly Challenge[];
}

function recentOf(invite: InviteIn<"submitted">, challenges: readonly Challenge[]): RecentSubmission {
  const reviewId = reviewIdFor(invite.token);
  return {
    reviewId,
    name: invite.name,
    assessment: challengeById(challenges, invite.challengeId).title,
    submittedAt: formatDate(invite.state.submittedAt),
    // Close and the crumb return to the dashboard, as from a role board or an assessment tab.
    href: reviewLinkOf(`/r/${reviewId}`, DEFAULT_QUERY, DASHBOARD_PATH),
  };
}

/** What waits for a review, newest first, and how many. */
export function dashboardOf({ invites, now, decisions = NO_DECISIONS, challenges = CHALLENGE_SEEDS }: DashboardInput): AdminDashboard {
  const waiting = invites
    .filter((invite): invite is InviteIn<"submitted"> => hasStatus(invite, "submitted"))
    .filter((invite) => listStatusOf(invite, decisionOf(invite.token, decisions), now) === "review_pending")
    .toSorted((a, b) => Date.parse(b.state.submittedAt) - Date.parse(a.state.submittedAt));
  return { recent: waiting.slice(0, RECENT_SUBMISSIONS_LIMIT).map((invite) => recentOf(invite, challenges)), reviewPending: waiting.length };
}
