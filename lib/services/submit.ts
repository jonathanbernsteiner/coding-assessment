import { buildAiPromptsRecord } from "../ai-prompts/record.ts";
import { type ArtifactRef, hasStatus, type Invite, type InviteIn, type Submission, type SubmitReason } from "../invite/schema.ts";
import { beginSubmit, completeSubmit, revertSubmit, type SubmitOutcome } from "../invite/transitions.ts";
import { errorMessage, logError, logWarning } from "../log.ts";
import { redactLines } from "../capture/redact.ts";
import { ARTIFACT_NAMES } from "../storage/artifact-store.ts";
import { type CollectedWork, WorkspaceGoneError } from "../workspace-gateway.ts";
import { sandboxTimeoutMsOf } from "../../workspace/config.ts";
import { attempt, type Commit, claim, commit, requireInvite, stopQuietly, tokenHint } from "./common.ts";
import type { Deps } from "./deps.ts";
import { CLOSING_NOTICES, USER_MESSAGES } from "./errors.ts";

export const NO_WORKSPACE_ERROR = "No workspace was running at submit (the last reset failed)";

/**
 * The AI conversations as one record, always stored (empty when no tool was used), so the review
 * page can tell "no prompts" from "not collected". Storing it must never cost the submit: a failure
 * (the hosted table not applied yet) is logged and the submission goes on.
 */
async function storeAiPrompts(deps: Deps, token: string, archive: Buffer | null): Promise<void> {
  const stored = await attempt(() => deps.aiPrompts.save(buildAiPromptsRecord(token, archive, deps.now())));
  if (!stored.ok) logError(`Store AI prompts of invite ${tokenHint(token)}`, stored.error);
}

/** The raw session archive, kept beside the record; best effort like the record itself. */
async function storeAiSessionsArchive(deps: Deps, token: string, archive: Buffer | null): Promise<ArtifactRef | null> {
  if (archive === null) return null;
  const stored = await attempt(() => deps.artifacts.put(token, ARTIFACT_NAMES.aiSessions, archive));
  if (stored.ok) return stored.value;
  logError(`Store the AI sessions archive of invite ${tokenHint(token)}`, stored.error);
  return null;
}

async function storeArtifacts(deps: Deps, token: string, work: CollectedWork): Promise<Submission> {
  const [notes, gitLog, tarball, aiSessions] = await Promise.all([
    work.notes === null ? null : deps.artifacts.put(token, ARTIFACT_NAMES.notes, Buffer.from(work.notes, "utf8")),
    deps.artifacts.put(token, ARTIFACT_NAMES.gitLog, Buffer.from(work.gitLog, "utf8")),
    deps.artifacts.put(token, ARTIFACT_NAMES.tarball, work.tarball),
    storeAiSessionsArchive(deps, token, work.aiSessions),
    // The commit log has no field on the submission: the review reads it under its fixed key (artifactKeyOf); older submissions have none.
    work.commitLog === undefined || work.commitLog.trim() === "" ? null : deps.artifacts.put(token, ARTIFACT_NAMES.commitLog, Buffer.from(work.commitLog, "utf8")),
    // Live activity's stored view, read under its fixed key like the commit log; masked before it is kept.
    work.activity === undefined ? null : deps.artifacts.put(token, ARTIFACT_NAMES.activity, Buffer.from(redactLines(work.activity), "utf8")),
  ]);
  return { notes, gitLog, tarball, aiSessions };
}

async function collectAndStore(deps: Deps, invite: Invite, sandboxId: string): Promise<Submission> {
  const { token } = invite;
  const work = await deps.workspaces.collect(sandboxId, await deps.challenges.get(invite.challengeId));
  const [submission] = await Promise.all([storeArtifacts(deps, token, work), storeAiPrompts(deps, token, work.aiSessions)]);
  return submission;
}

/** Saves the submit. */
async function finish(deps: Deps, submitting: InviteIn<"submitting">, outcome: SubmitOutcome): Promise<Commit> {
  return commit(deps, submitting, completeSubmit(submitting, outcome, deps.now()));
}

/**
 * Stores the work, saves the invite as submitted, and only then stops the sandbox:
 * if the save fails or is overtaken, the sandbox still runs and a retry can collect again.
 * A sandbox that is already gone ends the submission without files; any other failure
 * leaves the workspace running and the invite active, so the candidate (or the next
 * auto-submit) can try again.
 */
async function collectAndFinish(deps: Deps, submitting: InviteIn<"submitting">): Promise<Invite> {
  const { workspace } = submitting.state;
  if (workspace === null) {
    return (await finish(deps, submitting, { submission: null, collectionError: NO_WORKSPACE_ERROR })).invite;
  }

  const stored = await attempt(() => collectAndStore(deps, submitting, workspace.sandboxId));
  if (stored.ok) {
    const result = await finish(deps, submitting, { submission: stored.value, collectionError: null });
    if (result.saved) await stopQuietly(deps, workspace.sandboxId, "a submit", CLOSING_NOTICES.submitted);
    return result.invite;
  }
  const isGone = stored.error instanceof WorkspaceGoneError || (await isSandboxLifetimeOver(deps, submitting));
  // A gone sandbox is a known outcome the candidate and the team read on their pages: a warning, not an error.
  (isGone ? logWarning : logError)(`Collect submission for invite ${tokenHint(submitting.token)}`, stored.error);
  if (isGone) return (await finish(deps, submitting, { submission: null, collectionError: errorMessage(stored.error) })).invite;
  return (await commit(deps, submitting, revertSubmit(submitting, USER_MESSAGES.submitFailed))).invite;
}

/**
 * A sandbox stops by itself once its lifetime (the time limit plus a grace) is over: a collect that
 * still fails then has nothing left to reach, so the submit ends without files instead of being
 * retried on every page load. Before that, a retry may still succeed.
 */
async function isSandboxLifetimeOver(deps: Deps, submitting: InviteIn<"submitting">): Promise<boolean> {
  const since = submitting.state.bootedAt ?? submitting.state.startedAt;
  if (since === null) return false;
  const challenge = await deps.challenges.get(submitting.challengeId);
  return deps.now().getTime() - Date.parse(since) >= sandboxTimeoutMsOf(challenge);
}

/**
 * Collects NOTES.md, the git log, a repo tarball and the AI tools' sessions, stores them and stops the sandbox.
 * Runs once per invite: a second submit while one runs, or after it finished, changes nothing.
 */
export async function submitAssessment(deps: Deps, token: string, reason: SubmitReason): Promise<Invite> {
  const invite = await requireInvite(deps, token);
  if (!hasStatus(invite, "active")) return invite;

  const submitting = await claim(deps, invite, beginSubmit(invite, reason, deps.now()));
  if (submitting === null) return requireInvite(deps, token);
  return collectAndFinish(deps, submitting);
}
