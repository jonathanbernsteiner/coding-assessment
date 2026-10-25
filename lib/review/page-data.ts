/** What the review page reads for one candidate, in one go. Server only. */
import { switcherEntries, type SwitcherEntry } from "../admin/review-switcher.ts";
import type { AiPromptsRecord } from "../ai-prompts/schema.ts";
import { starterFilesOf } from "../challenges/starter-files.ts";
import type { Challenge } from "../challenges/schema.ts";
import { createStarterSource } from "../challenges/starter-source.ts";
import { decisionsByToken } from "../decisions/service.ts";
import { DEFAULT_DECISION, type DecisionKey } from "../decisions/schema.ts";
import type { InviteEvent } from "../history/events.ts";
import type { Actor } from "../history/actor.ts";
import { hasStatus, type Invite } from "../invite/schema.ts";
import { logError } from "../log.ts";
import { reviewRepo, startedInvites, submittedTexts } from "../server/review-page.ts";
import type { Stores } from "../storage/stores.ts";
import type { SubmittedRepo } from "../services/submitted-files.ts";
import type { SubmittedFile } from "../submission/files.ts";
import type { TranscriptRecord } from "../transcription/record.ts";
import type { Verdict } from "../verdicts/schema.ts";
import { commitsOf, filesTouched, walkthroughAnswers } from "./overview-stats.ts";

export interface ReviewPageData {
  readonly record: TranscriptRecord | null;
  readonly notes: string | null;
  readonly gitLog: string | null;
  /** The submitted repo for the Code tab and the files touched: its files, none, or unreadable with the reason. */
  readonly repo: SubmittedRepo;
  readonly verdicts: readonly Verdict[];
  readonly reviewer: Actor | null;
  readonly events: readonly InviteEvent[];
  readonly challenge: Challenge;
  readonly decision: DecisionKey;
  readonly others: readonly SwitcherEntry[];
  readonly commits: number;
  readonly filesTouched: number | null;
  readonly answers: { readonly answered: number; readonly total: number };
  /** The AI conversations collected at submit (the AI Prompts tab and tile); null when none were collected. */
  readonly aiPrompts: AiPromptsRecord | null;
}

/** The starter files (the repo folder or the uploaded archive), or none when they cannot be read (every submitted file then counts as touched). */
async function starterOrNone(stores: Pick<Stores, "artifacts">, challenge: Challenge): Promise<readonly SubmittedFile[]> {
  try {
    return await starterFilesOf(challenge, createStarterSource(stores.artifacts));
  } catch (error: unknown) {
    logError(`Read the starter files of ${challenge.id} for the review`, error);
    return [];
  }
}

const filesOf = (repo: SubmittedRepo): readonly SubmittedFile[] | null => (repo.kind === "files" ? repo.files : null);

/** Every tab reads the repo: the summary card's "Files touched" must read the same on all of them. */
export async function loadReviewPage(stores: Stores, invite: Invite, reviewer: Actor | null): Promise<ReviewPageData> {
  // The started invites were read to find this one (findInviteByReviewId); the switcher reads the same memoised list.
  const [record, texts, repo, verdicts, events, challenge, started, decisions, aiPrompts] = await Promise.all([
    stores.transcripts.get(invite.token),
    submittedTexts(stores, invite),
    reviewRepo(stores, invite),
    stores.verdicts.listByToken(invite.token),
    stores.events.listByToken(invite.token),
    stores.challenges.get(invite.challengeId),
    startedInvites(stores),
    decisionsByToken(stores.decisions),
    stores.aiPrompts.get(invite.token),
  ]);
  const files = filesOf(repo);
  const decision = decisions.get(invite.token) ?? DEFAULT_DECISION;
  const submitted = started.filter((other) => hasStatus(other, "submitted"));
  const starter = files === null ? [] : await starterOrNone(stores, challenge);
  return {
    record,
    notes: texts.notes,
    gitLog: texts.gitLog,
    repo,
    verdicts,
    reviewer,
    events,
    challenge,
    decision,
    others: switcherEntries(submitted, decisions, invite.token),
    commits: commitsOf(texts.gitLog).length,
    filesTouched: hasStatus(invite, "submitted") ? filesTouched(files, starter) : null,
    answers: walkthroughAnswers(invite, challenge.questions.length),
    aiPrompts,
  };
}
