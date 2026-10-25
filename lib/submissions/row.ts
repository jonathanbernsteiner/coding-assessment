/** One line of the reviewers' Submissions table: every invited candidate, with where they stand. Pure. */
import { type CandidateCard, candidateCardOf, NO_DECISIONS, SOURCE_LABELS } from "../admin/board.ts";
import { isSubmissionListed } from "../admin/find.ts";
import { decisionOf, type StatusView, statusViewOf } from "../admin/list-status.ts";
import type { DecisionKey } from "../decisions/schema.ts";
import { challengeById } from "../challenges/registry.ts";
import { findRoleByTitle, type Role } from "../challenges/roles.ts";
import type { Challenge } from "../challenges/schema.ts";
import { isPastDeadline } from "../invite/deadline.ts";
import { hasStatus, type Invite } from "../invite/schema.ts";
import { stageOf } from "../invite/stage.ts";
import { reviewIdFor } from "../review/identity.ts";
import { sessionFacts } from "../review/session-facts.ts";
import type { TranscriptRecord } from "../transcription/record.ts";
import { NO_REVIEWERS, type Reviewer } from "./reviewers.ts";

export interface SubmissionListRow {
  readonly reviewId: string;
  readonly name: string;
  readonly email: string;
  readonly challengeId: string;
  readonly challengeTitle: string;
  /** The role the challenge hires for: its title, and its id for the Role filter (null when no stored role carries that title). */
  readonly roleTitle: string;
  readonly roleId: string | null;
  /** Not started, Review pending, Reviewed or Expired, with the fine state as its key and detail word. */
  readonly status: StatusView;
  /** "Email invite" or "Bulk upload". */
  readonly source: string;
  /** ISO times: the invite (or upload), the deadline with any extension, the start and the submit. */
  readonly invitedAt: string;
  readonly deadline: string;
  readonly startedAt: string | null;
  readonly submittedAt: string | null;
  /** What the table sorts by and the date filter reads: the submit, else the start, else the deadline once it passed, else the invite. */
  readonly activityAt: string;
  readonly timeUsedMs: number | null;
  readonly timeLimitMs: number;
  /** Null for a candidate who never started: there is nothing to review. */
  readonly reviewHref: string | null;
  /** Whoever set the decision or wrote a note, oldest first, each once; empty before the first. */
  readonly reviewers: readonly Reviewer[];
  /** The team's decision: Pending until someone sets Advance or Reject. */
  readonly decision: DecisionKey;
  /** True once the code is in: the Decision dropdown shows, and the review opens. */
  readonly hasSubmission: boolean;
  /** The row's "⋯" menu and its dialogs read the candidate as the board card has it. */
  readonly actions: CandidateCard;
}

export interface RowSources {
  readonly invites: readonly Invite[];
  readonly records: readonly TranscriptRecord[];
  /** The challenges as stored (lib/challenges/store.ts): titles and time limits. */
  readonly challenges: readonly Challenge[];
  /** Each challenge's clock, with the env overrides applied (challenges/clocks.ts timeLimitsWith). */
  readonly timeLimitOf: (challenge: Pick<Challenge, "timeLimitMinutes">) => number;
  readonly now: Date;
  /** The roles as stored, for the Role column of the export and the Role filter; none known leaves roleId null. */
  readonly roles?: readonly Role[];
  /** Reviewers by invite token (reviewers.ts reviewersOf). */
  readonly reviewers?: ReadonlyMap<string, readonly Reviewer[]>;
  /** Decisions by invite token (lib/decisions/service.ts decisionsByToken). */
  readonly decisions?: ReadonlyMap<string, DecisionKey>;
  /** The app's origin for the candidate links the row menu copies; the links stay relative without it. */
  readonly origin?: string;
  /** Email sending is set up: the row menu's dialogs offer the email tick. */
  readonly isMailReady?: boolean;
}

const LOCAL_ORIGIN = "http://localhost";

const lastActivityOf = (invite: Invite, now: Date) => (isPastDeadline(invite.deadline, now) ? invite.deadline : invite.createdAt);

function rowOf(invite: Invite, record: TranscriptRecord | null, sources: RowSources): SubmissionListRow {
  const challenge = challengeById(sources.challenges, invite.challengeId);
  const facts = sessionFacts(invite, sources.timeLimitOf(challenge), sources.now);
  const reviewId = reviewIdFor(invite.token);
  const decisions = sources.decisions ?? NO_DECISIONS;
  const decision = decisionOf(invite.token, decisions);
  const status = statusViewOf(invite, record, sources.now, decision);
  return {
    reviewId,
    name: invite.name,
    email: invite.email,
    challengeId: invite.challengeId,
    challengeTitle: challenge.title,
    roleTitle: challenge.role,
    roleId: findRoleByTitle(sources.roles ?? [], challenge.role)?.id ?? null,
    status,
    source: SOURCE_LABELS[invite.source],
    invitedAt: invite.createdAt,
    deadline: invite.deadline,
    startedAt: facts.startedAt,
    submittedAt: facts.submittedAt,
    activityAt: facts.submittedAt ?? facts.startedAt ?? lastActivityOf(invite, sources.now),
    timeUsedMs: facts.timeUsedMs,
    timeLimitMs: facts.timeLimitMs,
    reviewHref: stageOf(invite) === "not_started" ? null : `/r/${reviewId}`,
    reviewers: (sources.reviewers ?? NO_REVIEWERS).get(invite.token) ?? [],
    decision,
    hasSubmission: hasStatus(invite, "submitted"),
    actions: candidateCardOf(invite, record, { now: sources.now, origin: sources.origin ?? LOCAL_ORIGIN, challenges: sources.challenges, isMailReady: sources.isMailReady ?? false, decisions }),
  };
}

/** The rows in storage order: everyone invited, the withdrawn included (query.ts hides them until asked); removed candidates, "Test runs" test runs and the merely uploaded are left out. */
export function submissionListRows(sources: RowSources): readonly SubmissionListRow[] {
  const byToken = new Map(sources.records.map((record) => [record.token, record]));
  return sources.invites.filter(isSubmissionListed).map((invite) => rowOf(invite, byToken.get(invite.token) ?? null, sources));
}
