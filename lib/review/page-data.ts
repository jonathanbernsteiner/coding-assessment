/** What the review page reads for one candidate, in one go. Server only. */
import { switcherEntries, type SwitcherEntry } from "../admin/review-switcher.ts";
import { starterFilesOf } from "../challenges/starter-files.ts";
import type { Challenge } from "../challenges/schema.ts";
import { createStarterSource } from "../challenges/starter-source.ts";
import { decisionsByToken, getDecision } from "../decisions/service.ts";
import type { DecisionKey } from "../decisions/schema.ts";
import type { InviteEvent } from "../history/events.ts";
import type { Actor } from "../history/actor.ts";
import { hasStatus, type Invite } from "../invite/schema.ts";
import { logError } from "../log.ts";
import { reviewFiles, submittedTexts } from "../server/review-page.ts";
import type { Stores } from "../storage/stores.ts";
import type { SubmittedFile } from "../submission/files.ts";
import type { TranscriptRecord } from "../transcription/record.ts";
import type { Verdict } from "../verdicts/schema.ts";
import { commitsOf, filesTouched, walkthroughAnswers } from "./overview-stats.ts";
import type { ReviewTab } from "./tabs.ts";

export interface ReviewPageData {
  readonly record: TranscriptRecord | null;
  readonly notes: string | null;
  readonly gitLog: string | null;
  /** The submitted repo, read for the Code tab and for the files touched; null when unreadable or not needed. */
  readonly files: readonly SubmittedFile[] | null;
  readonly verdicts: readonly Verdict[];
  readonly reviewer: Actor | null;
  readonly events: readonly InviteEvent[];
  readonly challenge: Challenge;
  readonly decision: DecisionKey;
  readonly others: readonly SwitcherEntry[];
  readonly commits: number;
  readonly filesTouched: number | null;
  readonly answers: { readonly answered: number; readonly total: number };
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

/** The overview and the code tab read the repo; the other tabs do not. */
const needsFiles = (tab: ReviewTab) => tab === "overview" || tab === "code";

export async function loadReviewPage(stores: Stores, invite: Invite, tab: ReviewTab, reviewer: Actor | null): Promise<ReviewPageData> {
  const [record, texts, files, verdicts, events, challenge, decision, submitted, decisions] = await Promise.all([
    stores.transcripts.get(invite.token),
    submittedTexts(stores, invite),
    needsFiles(tab) ? reviewFiles(stores, invite) : null,
    stores.verdicts.listByToken(invite.token),
    stores.events.listByToken(invite.token),
    stores.challenges.get(invite.challengeId),
    getDecision(stores.decisions, invite.token),
    stores.invites.listByStatus(["submitted"]),
    decisionsByToken(stores.decisions),
  ]);
  const starter = files === null ? [] : await starterOrNone(stores, challenge);
  return {
    record,
    notes: texts.notes,
    gitLog: texts.gitLog,
    files,
    verdicts,
    reviewer,
    events,
    challenge,
    decision,
    others: switcherEntries(submitted, decisions, invite.token),
    commits: commitsOf(texts.gitLog).length,
    filesTouched: hasStatus(invite, "submitted") ? filesTouched(files, starter) : null,
    answers: walkthroughAnswers(invite, challenge.questions.length),
  };
}
