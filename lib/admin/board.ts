/** The company invite page as plain data: four columns of candidate cards, Not started, Review pending, Reviewed and Expired. Pure. */
import { CHALLENGE_SEEDS, challengeById } from "../challenges/registry.ts";
import type { Challenge } from "../challenges/schema.ts";
import type { DecisionKey } from "../decisions/schema.ts";
import { formatDeadline, isPastDeadline } from "../invite/deadline.ts";
import { candidateLink } from "../invite/new-invite.ts";
import { type DeadlineExtension, hasStatus, type Invite } from "../invite/schema.ts";
import { isVideoMissing } from "../walkthrough/resume.ts";
import { stageOf } from "../invite/stage.ts";
import { reviewIdFor } from "../review/identity.ts";
import type { TranscriptRecord } from "../transcription/record.ts";
import { formatDate, formatDateTime } from "../format/dates.ts";
import { DEFAULT_EXTENSION_DAYS, type ExtensionOption, extensionOptions } from "./extension.ts";
import { isOnBoard } from "./find.ts";
import { resendLabelOf } from "./card-menu.ts";
import { decisionOf, LIST_STATUS_LABELS, LIST_STATUSES, type ListStatus, type StatusView, statusViewOf } from "./list-status.ts";
import { type MenuOffer, menuOf } from "./status.ts";

export const INVITES_PATH = "/r/invites";

/** The four columns carry the four statuses' names. */
const COLUMN_TITLES: Readonly<Record<ListStatus, string>> = LIST_STATUS_LABELS;

/** No decisions known: nobody is Reviewed. */
export const NO_DECISIONS: ReadonlyMap<string, DecisionKey> = new Map();

/** How the candidate got on the board, as Candidate details shows it. */
export const SOURCE_LABELS: Readonly<Record<Invite["source"], string>> = { email_invite: "Email invite", upload: "Bulk upload" };

export interface ExtendView {
  readonly label: string;
  /** "Grant Ada extra time. The deadline is now …" */
  readonly intro: string;
  readonly defaultDays: number;
  readonly options: readonly ExtensionOption[];
  /** The invitation with the new date only goes to candidates who have not started. */
  readonly canNotify: boolean;
}

/** A board card, and everything the card menu's dialogs need (components/admin/candidate-actions). */
export interface CandidateCard {
  readonly token: string;
  readonly reviewId: string;
  readonly challengeId: string;
  readonly name: string;
  readonly email: string;
  readonly assessment: string;
  /** The role the challenge hires for, for Candidate details. */
  readonly role: string;
  /** "Email invite" or "Bulk upload". */
  readonly source: string;
  /** "Oct 23, 2026": the day of the invite (or upload), for Candidate details. */
  readonly invitedOn: string;
  /** The code is in, the walkthrough is not: Reopen walkthrough sends the missing-video email. */
  readonly isVideoMissing: boolean;
  /** Email sending is set up on this server. */
  readonly canEmail: boolean;
  /** Not started, Review pending, Reviewed or Expired, with the fine state as its key and detail word. */
  readonly status: StatusView;
  /** The team's decision: Pending until someone sets Advance or Reject (a Reviewed card shows it as a chip). */
  readonly decision: DecisionKey;
  readonly link: string;
  /** Cards of candidates who are done with the workspace open their review page. */
  readonly reviewHref: string | null;
  /** The invitation email as sent, for Candidate details. */
  readonly emailPreviewHref: string;
  readonly invitedAt: string;
  readonly deadline: string;
  readonly emailedAt: string | null;
  readonly startedAt: string | null;
  readonly submittedAt: string | null;
  readonly extension: DeadlineExtension | null;
  readonly menu: MenuOffer;
  /** "Send invitation" while no email ever went out, else "Resend invitation". */
  readonly resendLabel: string;
  readonly extend: ExtendView | null;
}

export interface BoardColumn {
  readonly status: ListStatus;
  readonly title: string;
  readonly cards: readonly CandidateCard[];
  /** "View all": Submissions on this column's tile, narrowed to the board's role (lib/admin/board-links.ts); null before the role is known. */
  readonly viewAllHref: string | null;
}

export interface Board {
  readonly columns: readonly BoardColumn[];
  /** Bulk uploaded and not invited yet: the "Awaiting invite" list under the columns. */
  readonly awaiting: readonly CandidateCard[];
}

const emailPreviewPath = (reviewId: string) => `${INVITES_PATH}/${reviewId}/email`;
const when = (iso: string | null) => (iso === null ? null : formatDateTime(iso));

function extendView(invite: Invite, challenge: Challenge, now: Date): ExtendView {
  const current = formatDeadline(new Date(invite.deadline));
  const deadlineLine = isPastDeadline(invite.deadline, now)
    ? `Their deadline passed ${current}, so the days start today.`
    : `The deadline is now ${current}.`;
  const replaces = invite.extension === null ? "" : " Extending again replaces that.";
  return {
    label: invite.extension === null ? "Extend deadline" : `Extend deadline (+${invite.extension.days}d)`,
    intro: `Grant ${invite.name} extra time. ${deadlineLine}${replaces}`,
    defaultDays: invite.extension?.days ?? DEFAULT_EXTENSION_DAYS,
    options: extensionOptions(invite, challenge, now),
    canNotify: stageOf(invite) === "not_started",
  };
}

export interface CardContext {
  readonly now: Date;
  readonly origin: string;
  /** The challenges as stored: titles and deadline days. */
  readonly challenges: readonly Challenge[];
  /** Email sending is set up: the dialogs offer "Email the candidate", Remind all sends. */
  readonly isMailReady: boolean;
  /** The team's decisions by invite token: what makes a card Reviewed. */
  readonly decisions?: ReadonlyMap<string, DecisionKey>;
}

/** One candidate as a card, with what its menu and dialogs need. The Submissions table and the challenge's Submissions tab build theirs the same way. */
export function candidateCardOf(invite: Invite, record: TranscriptRecord | null, context: CardContext): CandidateCard {
  return cardOf(invite, statusViewOf(invite, record, context.now, decisionOf(invite.token, context.decisions ?? NO_DECISIONS)), context);
}

function cardOf(invite: Invite, status: StatusView, context: CardContext): CandidateCard {
  const { now, origin } = context;
  const reviewId = reviewIdFor(invite.token);
  const menu = menuOf(invite, now);
  const challenge = challengeById(context.challenges, invite.challengeId);
  /** The card opens its review once the candidate is done with the workspace (submitted, expired or withdrawn after a start). */
  const isReviewable = stageOf(invite) !== "not_started" && status.key !== "in_progress";
  return {
    token: invite.token,
    reviewId,
    challengeId: invite.challengeId,
    name: invite.name,
    email: invite.email,
    assessment: challenge.title,
    role: challenge.role,
    source: SOURCE_LABELS[invite.source],
    invitedOn: formatDate(invite.createdAt),
    isVideoMissing: isVideoMissing(invite),
    canEmail: context.isMailReady,
    status,
    decision: decisionOf(invite.token, context.decisions ?? NO_DECISIONS),
    link: candidateLink(origin, invite.token),
    reviewHref: isReviewable ? `/r/${reviewId}` : null,
    emailPreviewHref: emailPreviewPath(reviewId),
    invitedAt: formatDateTime(invite.createdAt),
    deadline: formatDeadline(new Date(invite.deadline)),
    emailedAt: when(invite.emailedAt),
    startedAt: when("startedAt" in invite.state ? invite.state.startedAt : null),
    submittedAt: when(hasStatus(invite, "submitted") ? invite.state.submittedAt : null),
    extension: invite.extension,
    menu,
    resendLabel: resendLabelOf(invite.emailedAt),
    extend: menu.extend ? extendView(invite, challenge, now) : null,
  };
}

/** Newest first: by submit for submitted cards, by invite otherwise. */
const recency = (invite: Invite) => Date.parse(hasStatus(invite, "submitted") ? invite.state.submittedAt : invite.createdAt);

/**
 * Not started, Review pending, Reviewed, Expired, plus the Awaiting invite list (the Stale > 5d count lives on Submissions).
 * Removed candidates and test runs are left out. Withdrawn candidates keep their column with the
 * detail "withdrawn"; the board hides them until Withdrawn is ticked in its Filter (board-filter.ts).
 */
export function boardOf(
  invites: readonly Invite[],
  records: readonly TranscriptRecord[],
  now: Date,
  origin: string,
  challenges: readonly Challenge[] = CHALLENGE_SEEDS,
  isMailReady: boolean = false,
  decisions: ReadonlyMap<string, DecisionKey> = NO_DECISIONS,
): Board {
  const context: CardContext = { now, origin, challenges, isMailReady, decisions };
  const byToken = new Map(records.map((record) => [record.token, record]));
  const onBoard = invites
    .filter(isOnBoard)
    .toSorted((a, b) => recency(b) - recency(a))
    .map((invite) => ({ invite, status: statusViewOf(invite, byToken.get(invite.token) ?? null, now, decisionOf(invite.token, decisions)) }));
  const listed = onBoard.filter(({ status }) => status.key !== "uploaded");
  return {
    columns: LIST_STATUSES.map((status) => ({
      status,
      title: COLUMN_TITLES[status],
      viewAllHref: null,
      cards: listed.filter((card) => card.status.list === status).map(({ invite, status: view }) => cardOf(invite, view, context)),
    })),
    awaiting: onBoard.filter(({ status }) => status.key === "uploaded").map(({ invite, status }) => cardOf(invite, status, context)),
  };
}
