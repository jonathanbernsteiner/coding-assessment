import { hasStatus, type Invite, type InviteIn, type Submission, type SubmitReason } from "../invite/schema.ts";
import { completeSubmit, revertSubmit, type SubmitOutcome, beginSubmit } from "../invite/transitions.ts";
import { errorMessage, logError } from "../log.ts";
import { ARTIFACT_NAMES } from "../storage/artifact-store.ts";
import { WorkspaceGoneError } from "../workspace-gateway.ts";
import { attempt, claim, commit, requireInvite, stopQuietly, tokenHint } from "./common.ts";
import type { Deps } from "./deps.ts";
import { USER_MESSAGES } from "./errors.ts";

export const NO_WORKSPACE_ERROR = "No workspace was running at submit (the last reset failed)";

async function collectAndStore(deps: Deps, token: string, sandboxId: string): Promise<Submission> {
  const work = await deps.workspaces.collect(sandboxId);
  const [notes, gitLog, tarball] = await Promise.all([
    work.notes === null ? null : deps.artifacts.put(token, ARTIFACT_NAMES.notes, Buffer.from(work.notes, "utf8")),
    deps.artifacts.put(token, ARTIFACT_NAMES.gitLog, Buffer.from(work.gitLog, "utf8")),
    deps.artifacts.put(token, ARTIFACT_NAMES.tarball, work.tarball),
  ]);
  return { notes, gitLog, tarball };
}

async function finish(deps: Deps, submitting: InviteIn<"submitting">, outcome: SubmitOutcome): Promise<Invite> {
  return (await commit(deps, submitting, completeSubmit(submitting, outcome, deps.now()))).invite;
}

/**
 * Stores the work, then stops the sandbox. A sandbox that is already gone ends the
 * submission without files; any other failure leaves the workspace running and the
 * invite active, so the candidate (or the next auto-submit) can try again.
 */
async function collectAndFinish(deps: Deps, submitting: InviteIn<"submitting">): Promise<Invite> {
  const { workspace } = submitting.state;
  if (workspace === null) return finish(deps, submitting, { submission: null, collectionError: NO_WORKSPACE_ERROR });

  const stored = await attempt(() => collectAndStore(deps, submitting.token, workspace.sandboxId));
  if (stored.ok) {
    await stopQuietly(deps, workspace.sandboxId, "a submit");
    return finish(deps, submitting, { submission: stored.value, collectionError: null });
  }
  logError(`Collect submission for invite ${tokenHint(submitting.token)}`, stored.error);
  if (stored.error instanceof WorkspaceGoneError) {
    return finish(deps, submitting, { submission: null, collectionError: errorMessage(stored.error) });
  }
  return (await commit(deps, submitting, revertSubmit(submitting, USER_MESSAGES.submitFailed))).invite;
}

/**
 * Collects NOTES.md, the git log and a repo tarball, stores them and stops the sandbox.
 * Runs once per invite: a second submit while one runs, or after it finished, changes nothing.
 */
export async function submitAssessment(deps: Deps, token: string, reason: SubmitReason): Promise<Invite> {
  const invite = await requireInvite(deps, token);
  if (!hasStatus(invite, "active")) return invite;

  const submitting = await claim(deps, invite, beginSubmit(invite, reason, deps.now()));
  if (submitting === null) return requireInvite(deps, token);
  return collectAndFinish(deps, submitting);
}
