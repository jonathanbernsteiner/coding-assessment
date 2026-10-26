import { hasStatus, type InviteIn } from "../invite/schema.ts";
import { startExplore, withWalkthrough } from "../invite/transitions.ts";
import type { ChunkRef } from "../storage/recording-store.ts";
import { applyEvent, currentTake, firstTakeAfter, progressOf } from "../walkthrough/progress.ts";
import { isWindowClosed } from "../walkthrough/window.ts";
import { questionsOf } from "../walkthrough/questions.ts";
import type { ChunkParams, WalkthroughEvent, WalkthroughProgress } from "../walkthrough/schema.ts";
import { requireInvite } from "./common.ts";
import type { Deps } from "./deps.ts";
import { USER_MESSAGES, WalkthroughClosedError, WalkthroughConflictError } from "./errors.ts";

/** A save can lose to a concurrent one (two tabs, a resend); this many tries settle it. */
const MAX_SAVE_ATTEMPTS = 3;
/** A chunk covers a few seconds; anything far bigger is not one of ours. */
export const MAX_CHUNK_BYTES = 16 * 1024 * 1024;

/** A submitted invite whose reopened window, if any, is still open (lib/walkthrough/window.ts). */
async function submittedInvite(deps: Deps, token: string): Promise<InviteIn<"submitted">> {
  const invite = await requireInvite(deps, token);
  if (!hasStatus(invite, "submitted")) throw new WalkthroughClosedError(USER_MESSAGES.walkthroughNotOpen);
  if (isWindowClosed(invite.state, deps.now())) throw new WalkthroughClosedError(USER_MESSAGES.walkthroughWindowClosed);
  return invite;
}

/** Where the walkthrough stands, for the record page to start or resume. */
export async function walkthroughProgress(deps: Deps, token: string): Promise<WalkthroughProgress> {
  return progressOf((await submittedInvite(deps, token)).state.walkthrough);
}

/**
 * Applies one event from the record page and saves it (compare and set on the invite version).
 * A resent event changes nothing; one that does not fit throws WalkthroughConflictError.
 * The save that completes the walkthrough tells the team.
 */
export async function recordWalkthroughEvent(
  deps: Deps,
  token: string,
  event: WalkthroughEvent,
  attempt: number = 1,
): Promise<WalkthroughProgress> {
  const invite = await submittedInvite(deps, token);
  // The invite's own questions once its record page opened: a reorder in Setup meanwhile changes nothing here.
  const questions = questionsOf(invite, await deps.challenges.get(invite.challengeId));
  const result = applyEvent(invite.state.walkthrough, event, deps.now(), questions.length, firstTakeAfter(invite.state.walkthroughArchive));
  if (!result.ok) throw new WalkthroughConflictError(result.reason);
  if (!result.changed) return progressOf(result.walkthrough);
  const saved = withWalkthrough(invite, result.walkthrough, questions);
  if (await deps.invites.save(saved, invite.version)) {
    if (result.walkthrough.status === "submitted") deps.notify?.({ kind: "walkthroughDone", invite: saved });
    return progressOf(result.walkthrough);
  }
  if (attempt >= MAX_SAVE_ATTEMPTS) throw new Error(`Walkthrough ${event.type} lost ${attempt} saves in a row`);
  return recordWalkthroughEvent(deps, token, event, attempt + 1);
}

/**
 * The record page opened: its explore clock starts once and keeps running, so a candidate who leaves
 * and comes back gets no fresh explore time, and the assessment's questions are copied onto the invite.
 * Returns when it started; a repeat changes nothing.
 */
export async function startExploreClock(deps: Deps, token: string, attempt: number = 1): Promise<string> {
  const invite = await submittedInvite(deps, token);
  if (invite.state.walkthrough?.status === "submitted") throw new WalkthroughClosedError(USER_MESSAGES.walkthroughSubmitted);
  if (invite.state.exploreStartedAt !== null) return invite.state.exploreStartedAt;
  const now = deps.now();
  const { questions } = await deps.challenges.get(invite.challengeId);
  if (await deps.invites.save(startExplore(invite, now, questions), invite.version)) return now.toISOString();
  if (attempt >= MAX_SAVE_ATTEMPTS) throw new Error(`Explore start lost ${attempt} saves in a row`);
  return startExploreClock(deps, token, attempt + 1);
}

/** Stores one uploaded chunk of a take that exists, while the walkthrough is still recording. */
export async function storeRecordingChunk(
  deps: Deps,
  token: string,
  chunk: ChunkParams,
  content: Buffer,
): Promise<ChunkRef> {
  const { walkthrough } = (await submittedInvite(deps, token)).state;
  if (walkthrough === null) throw new WalkthroughConflictError("Chunk before the first take");
  if (walkthrough.status !== "recording") throw new WalkthroughClosedError(USER_MESSAGES.walkthroughSubmitted);
  if (chunk.take > (currentTake(walkthrough) ?? 0)) throw new WalkthroughConflictError(`Chunk for unknown take ${chunk.take}`);
  if (content.byteLength === 0 || content.byteLength > MAX_CHUNK_BYTES) {
    throw new WalkthroughConflictError(`Chunk of ${content.byteLength} bytes`);
  }
  return deps.recordings.putChunk(token, chunk, content);
}
