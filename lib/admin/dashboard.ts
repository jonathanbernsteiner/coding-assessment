import { CHALLENGE_SEEDS, challengeById } from "../challenges/registry.ts";
import type { Challenge } from "../challenges/schema.ts";
import type { DecisionKey } from "../decisions/schema.ts";
import { hasStatus, type Invite, type InviteIn } from "../invite/schema.ts";
import { reviewIdFor } from "../review/identity.ts";
import type { TranscriptRecord } from "../transcription/record.ts";
import { formatDate } from "../format/dates.ts";
import { DEFAULT_QUERY, reviewLinkOf } from "../submissions/params.ts";
import { NO_DECISIONS } from "./board.ts";
import { decisionOf, type StatusView, statusViewOf } from "./list-status.ts";

export const DASHBOARD_PATH = "/r/dashboard";

/** How many submissions "Recent submissions" lists. */
export const RECENT_SUBMISSIONS_LIMIT = 5;

export interface RecentSubmission {
  readonly reviewId: string;
  readonly name: string;
  readonly assessment: string;
  /** Review pending or Reviewed, with its detail word. */
  readonly status: StatusView;
  /** Pending, Advance or Reject: a Reviewed row shows it as a chip. */
  readonly decision: DecisionKey;
  readonly submittedAt: string;
  readonly href: string;
}

export interface AdminDashboard {
  readonly recent: readonly RecentSubmission[];
  /** Every submission still Review pending (no decision yet), not only the recent ones: the Submissions page's tile counts the same. */
  readonly reviewPending: number;
}

export interface DashboardInput {
  /** Listed invites only (removed, withdrawn and test runs left out by the caller). */
  readonly invites: readonly Invite[];
  readonly records: readonly TranscriptRecord[];
  readonly now: Date;
  /** The team's decisions by invite token (lib/decisions/service.ts decisionsByToken). */
  readonly decisions?: ReadonlyMap<string, DecisionKey>;
  /** The challenges as stored (lib/challenges/store.ts); the seeds when left out (tests). */
  readonly challenges?: readonly Challenge[];
}

interface Submitted {
  readonly invite: InviteIn<"submitted">;
  readonly status: StatusView;
  readonly decision: DecisionKey;
}

function recentOf({ invite, status, decision }: Submitted, challenges: readonly Challenge[]): RecentSubmission {
  const reviewId = reviewIdFor(invite.token);
  return {
    reviewId,
    name: invite.name,
    assessment: challengeById(challenges, invite.challengeId).title,
    status,
    decision,
    submittedAt: formatDate(invite.state.submittedAt),
    href: reviewLinkOf(`/r/${reviewId}`, DEFAULT_QUERY, DASHBOARD_PATH),
  };
}

/** The newest submissions first, and how many wait for a decision. */
export function dashboardOf({ invites, records, now, decisions = NO_DECISIONS, challenges = CHALLENGE_SEEDS }: DashboardInput): AdminDashboard {
  const byToken = new Map(records.map((record) => [record.token, record]));
  const submitted = invites
    .filter((invite): invite is InviteIn<"submitted"> => hasStatus(invite, "submitted"))
    .map((invite): Submitted => {
      const decision = decisionOf(invite.token, decisions);
      return { invite, decision, status: statusViewOf(invite, byToken.get(invite.token) ?? null, now, decision) };
    });
  const recent = submitted
    .toSorted((a, b) => Date.parse(b.invite.state.submittedAt) - Date.parse(a.invite.state.submittedAt))
    .slice(0, RECENT_SUBMISSIONS_LIMIT)
    .map((entry) => recentOf(entry, challenges));
  return { recent, reviewPending: submitted.filter(({ status }) => status.list === "review_pending").length };
}
