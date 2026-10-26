/**
 * What the review page reads for one candidate, in two parts: the head (who, where they stand, the
 * decision, the notes, the history, the list walked by previous / next), shown at once, and the work
 * (NOTES.md, the git log and commit log, the submitted repo against the starter), which streams in after. Server only.
 */
import type { AiPromptsRecord } from "../ai-prompts/schema.ts";
import { storedStarterFilesOf } from "../challenges/starter-files.ts";
import type { Challenge, ChallengeQuestion } from "../challenges/schema.ts";
import { decisionsByToken } from "../decisions/service.ts";
import { DEFAULT_DECISION, type DecisionKey } from "../decisions/schema.ts";
import type { InviteEvent } from "../history/events.ts";
import { hasStatus, type Invite } from "../invite/schema.ts";
import { logError } from "../log.ts";
import { reviewRepo, startedInvites, submittedTexts } from "../server/review-page.ts";
import { loadSubmissionRows } from "../server/submissions-page.ts";
import { teamDeps } from "../server/team-context.ts";
import { displayNamesById, namesById } from "../team/display-name.ts";
import { listTeam } from "../team/members.ts";
import type { SubmittedRepo } from "../services/submitted-files.ts";
import { ARTIFACT_NAMES, artifactKeyOf } from "../storage/artifact-store.ts";
import type { Stores } from "../storage/stores.ts";
import type { SubmittedFile } from "../submission/files.ts";
import type { TranscriptRecord } from "../transcription/record.ts";
import type { Verdict } from "../verdicts/schema.ts";
import { questionsOf } from "../walkthrough/questions.ts";
import { parseCommitLog, type SessionCommit } from "./commit-log.ts";
import { type ListContext, type ReviewWalk, reviewWalk } from "./list-context.ts";
import type { ReviewList } from "./tabs.ts";
import { type AnswerCount, commitCount, filesTouched, walkthroughAnswers } from "./overview-stats.ts";
import { reviewIdFor } from "./identity.ts";

export interface ReviewHead {
  readonly record: TranscriptRecord | null;
  /** The reviewers' notes (old verdict rows among them). */
  readonly notes: readonly Verdict[];
  readonly events: readonly InviteEvent[];
  readonly challenge: Challenge;
  /** The questions the candidate's walkthrough asked (lib/walkthrough/questions.ts): what labels their answers. */
  readonly questions: readonly ChallengeQuestion[];
  readonly decision: DecisionKey;
  readonly walk: ReviewWalk;
  /** When the workspace came up ("Assessment started"), from the history; null when not logged. */
  readonly bootedAt: string | null;
  /** Null before the submit; on a submitted candidate also when the video is missing. */
  readonly answers: (AnswerCount & { readonly isVideoMissing: boolean }) | null;
  /** Each team member's avatar text by id (lib/team/display-name.ts): the notes' avatars. */
  readonly displayNames: ReadonlyMap<string, string>;
  /** Members' current names by id, for the notes' authors. */
  readonly names: ReadonlyMap<string, string>;
}

export interface ReviewWork {
  /** The candidate's NOTES.md. */
  readonly notesFile: string | null;
  readonly gitLog: string | null;
  /** The session's commits with dates and changed lines; null for submissions by an older version (no commit log stored). */
  readonly commitLog: readonly SessionCommit[] | null;
  /** The submitted repo for the Code tab and the files touched: its files, none, or unreadable with the reason. */
  readonly repo: SubmittedRepo;
  /** Null when the git log is missing or unreadable. */
  readonly commits: number | null;
  readonly filesTouched: number | null;
  /** The AI conversations collected at submit (the AI chats tab, its number and the Session rows); null when none were collected. */
  readonly aiPrompts: AiPromptsRecord | null;
}

const earliestBoot = (events: readonly InviteEvent[]) =>
  events
    .filter((event) => event.type === "workspace_booted")
    .map((event) => event.at)
    .toSorted()[0] ?? null;

/** The head: quick reads only, so the name, status and panel show before the repo is opened. */
export async function loadReviewHead(stores: Stores, invite: Invite, context: ListContext, hrefOf: (reviewId: string, list: ReviewList) => string, now: Date): Promise<ReviewHead> {
  const [record, notes, events, challenge, decisions, rows, team, started] = await Promise.all([
    stores.transcripts.get(invite.token),
    stores.verdicts.listByToken(invite.token),
    stores.events.listByToken(invite.token),
    stores.challenges.get(invite.challengeId),
    decisionsByToken(stores.decisions),
    loadSubmissionRows(now),
    listTeam(teamDeps()),
    // The reviews that open: the same memoised list findInviteByReviewId read.
    startedInvites(stores),
  ]);
  const openable = new Set(started.map((other) => reviewIdFor(other.token)));
  const isSubmitted = hasStatus(invite, "submitted");
  const isVideoMissing = !isSubmitted || invite.state.walkthrough?.status !== "submitted";
  const questions = questionsOf(invite, challenge);
  return {
    record,
    notes,
    events,
    challenge,
    questions,
    decision: decisions.get(invite.token) ?? DEFAULT_DECISION,
    walk: reviewWalk(rows, context, reviewIdFor(invite.token), now, hrefOf, (reviewId) => openable.has(reviewId)),
    bootedAt: earliestBoot(events),
    answers: isSubmitted ? { ...walkthroughAnswers(invite, questions.length), isVideoMissing } : null,
    displayNames: displayNamesById(team),
    names: namesById(team),
  };
}

/** The starter files (the repo folder or the uploaded archive), or none when they cannot be read (every submitted file then counts as touched). */
async function starterOrNone(stores: Pick<Stores, "artifacts" | "challenges">, challengeId: string): Promise<readonly SubmittedFile[]> {
  try {
    return await storedStarterFilesOf(await stores.challenges.get(challengeId), stores.artifacts);
  } catch (error: unknown) {
    logError(`Read the starter files of ${challengeId} for the review`, error);
    return [];
  }
}

/** The stored commit log; null when there is none (older submissions) or it cannot be read. */
async function commitLogOf(stores: Pick<Stores, "artifacts">, invite: Invite): Promise<readonly SessionCommit[] | null> {
  if (!hasStatus(invite, "submitted") || invite.state.submission === null) return null;
  try {
    const stored = await stores.artifacts.get(artifactKeyOf(invite.token, ARTIFACT_NAMES.commitLog));
    return parseCommitLog(stored === null ? null : stored.toString("utf8"));
  } catch (error: unknown) {
    logError("Read the commit log for the review", error);
    return null;
  }
}

const filesOf = (repo: SubmittedRepo): readonly SubmittedFile[] | null => (repo.kind === "files" ? repo.files : null);

/**
 * The work: every tab reads the repo, so the summary's "Files touched" reads the same on all of them.
 * Every read starts at once (the starter beside the repo, for a submitted candidate), and the page starts
 * this beside the head instead of after it.
 */
export async function loadReviewWork(stores: Stores, invite: Invite): Promise<ReviewWork> {
  const isSubmitted = hasStatus(invite, "submitted");
  const [texts, repo, commitLog, aiPrompts, starterFiles] = await Promise.all([
    submittedTexts(stores, invite),
    reviewRepo(stores, invite),
    commitLogOf(stores, invite),
    stores.aiPrompts.get(invite.token),
    isSubmitted ? starterOrNone(stores, invite.challengeId) : [],
  ]);
  const files = filesOf(repo);
  const starter = files === null ? [] : starterFiles;
  return {
    notesFile: texts.notes,
    gitLog: texts.gitLog,
    commitLog,
    repo,
    commits: commitLog?.length ?? commitCount(texts.gitLog),
    filesTouched: isSubmitted ? filesTouched(files, starter) : null,
    aiPrompts,
  };
}
