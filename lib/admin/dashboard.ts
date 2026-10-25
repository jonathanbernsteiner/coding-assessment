/** The admin dashboard as plain data: one card per role with its funnel, and the latest submissions. Pure. */
import { CHALLENGE_SEEDS, challengeById } from "../challenges/registry.ts";
import type { Challenge } from "../challenges/schema.ts";
import { type Role, roleChipsOf, rolePath, ROLES } from "../challenges/roles.ts";
import type { DecisionKey } from "../decisions/schema.ts";
import { hasStatus, type Invite, type InviteIn } from "../invite/schema.ts";
import { reviewIdFor } from "../review/identity.ts";
import type { TranscriptRecord } from "../transcription/record.ts";
import { formatSubmitted } from "../walkthrough/submitted.ts";
import { NO_DECISIONS, NO_VERDICTS, type VerdictChip } from "./board.ts";
import { controlSignalsOf, type StatusView, statusViewOf } from "./list-status.ts";

export const DASHBOARD_PATH = "/r/dashboard";

/** How many submissions "Recent submissions" lists. */
export const RECENT_SUBMISSIONS_LIMIT = 5;

export interface RoleFunnel {
  /** Every invite on the role, whatever happened since. */
  readonly invited: number;
  /** Submitted code, with or without the video, transcribed or not; the controlled ones included. */
  readonly completed: number;
  /** A decision set or a verdict given. */
  readonly controlled: number;
}

export interface RoleSummary {
  readonly id: string;
  readonly title: string;
  readonly chips: readonly string[];
  readonly href: string;
  /** False once marked as filled: the row shows Filled instead of Open. */
  readonly isOpen: boolean;
  /** Completed and not controlled yet: what waits on the team. */
  readonly pending: number;
  readonly funnel: RoleFunnel;
}

export interface RecentSubmission {
  readonly reviewId: string;
  readonly name: string;
  readonly assessment: string;
  readonly status: StatusView;
  readonly verdict: VerdictChip | null;
  /** "Oct 23, 2026 at 2:45 PM PDT" */
  readonly submittedAt: string;
  readonly href: string;
}

export interface AdminDashboard {
  readonly roles: readonly RoleSummary[];
  readonly recent: readonly RecentSubmission[];
}

export interface DashboardInput {
  /** Listed invites only (removed and test runs left out by the caller). */
  readonly invites: readonly Invite[];
  readonly records: readonly TranscriptRecord[];
  readonly now: Date;
  readonly verdicts?: ReadonlyMap<string, VerdictChip>;
  /** The team's decisions by invite token (lib/decisions/service.ts decisionsByToken). */
  readonly decisions?: ReadonlyMap<string, DecisionKey>;
  readonly roles?: readonly Role[];
  /** The challenges as stored (lib/challenges/store.ts); the seeds when left out (tests). */
  readonly challenges?: readonly Challenge[];
}

interface Classified {
  readonly invite: Invite;
  readonly status: StatusView;
}

function roleSummaryOf(role: Role, classified: readonly Classified[], challenges: readonly Challenge[]): RoleSummary {
  const ofRole = classified.filter(({ invite }) => challengeById(challenges, invite.challengeId).role === role.title);
  const completed = ofRole.filter(({ status }) => status.list !== "invited");
  const controlled = completed.filter(({ status }) => status.list === "controlled");
  return {
    id: role.id,
    title: role.title,
    chips: roleChipsOf(role),
    href: rolePath(role.id),
    isOpen: role.isOpen,
    pending: completed.length - controlled.length,
    funnel: { invited: ofRole.length, completed: completed.length, controlled: controlled.length },
  };
}

function recentOf(invite: InviteIn<"submitted">, status: StatusView, verdicts: ReadonlyMap<string, VerdictChip>, challenges: readonly Challenge[]): RecentSubmission {
  const reviewId = reviewIdFor(invite.token);
  return {
    reviewId,
    name: invite.name,
    assessment: challengeById(challenges, invite.challengeId).title,
    status,
    verdict: verdicts.get(invite.token) ?? null,
    submittedAt: formatSubmitted(new Date(invite.state.submittedAt)),
    href: `/r/${reviewId}`,
  };
}

/** Every role with its funnel and what waits on the team, and the newest submissions first. */
export function dashboardOf({ invites, records, now, verdicts = NO_VERDICTS, decisions = NO_DECISIONS, roles = ROLES, challenges = CHALLENGE_SEEDS }: DashboardInput): AdminDashboard {
  const byToken = new Map(records.map((record) => [record.token, record]));
  const classified = invites.map((invite) => ({ invite, status: statusViewOf(invite, byToken.get(invite.token) ?? null, now, controlSignalsOf(invite.token, decisions, verdicts)) }));
  const recent = classified
    .flatMap(({ invite, status }) => (hasStatus(invite, "submitted") ? [{ invite, status }] : []))
    .toSorted((a, b) => Date.parse(b.invite.state.submittedAt) - Date.parse(a.invite.state.submittedAt))
    .slice(0, RECENT_SUBMISSIONS_LIMIT)
    .map(({ invite, status }) => recentOf(invite, status, verdicts, challenges));
  return { roles: roles.map((role) => roleSummaryOf(role, classified, challenges)), recent };
}
