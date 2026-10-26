/**
 * Pure state transitions of an invite. Each returns a new invite with the version raised by one;
 * none touches storage or sandboxes. The services decide when to apply them.
 */
import { sandboxTimeoutMsOf } from "../../workspace/config.ts";
import type { Challenge, ChallengeQuestion } from "../challenges/schema.ts";
import type { Walkthrough } from "../walkthrough/schema.ts";
import type { ArchivedWalkthrough, Invite, InviteIn, InviteState, ReopenWindow, Submission, SubmitReason, WorkspaceRef } from "./schema.ts";

/** A boot, reset or submit claim older than this is treated as crashed and may be retried. */
export const OPERATION_STALE_MS = 5 * 60_000;

/** Kept free before the sandbox's own timeout, so an entry never races a sandbox that is about to stop. */
const ENTER_MARGIN_MS = 60_000;
/**
 * A booted workspace nobody entered within this window is given up: the sandbox stops itself at its
 * boot timeout anyway, so the invite goes back to the start (the clock never ran) instead of idling.
 */
export function enterWindowMsOf(challenge: Pick<Challenge, "timeLimitMinutes">): number {
  return sandboxTimeoutMsOf(challenge) - ENTER_MARGIN_MS;
}

/** Shown on the start card after an unattended workspace was given up. */
export const UNATTENDED_MESSAGE =
  "Your workspace was stopped because it wasn't opened in time. Your time had not started; boot it again when you're ready.";

function withState<S extends InviteState>(invite: Invite, state: S): Omit<Invite, "state"> & { state: S } {
  return { ...invite, version: invite.version + 1, state };
}

export function isStale(sinceIso: string, now: Date): boolean {
  return now.getTime() - Date.parse(sinceIso) >= OPERATION_STALE_MS;
}

/**
 * Replaces a crashed claim with the state it came from, so the candidate can retry:
 * a stuck boot becomes invited, a stuck reset an active invite without a workspace,
 * a stuck submit active again. Returns null when there is nothing stale.
 */
export function settleStale(invite: Invite, now: Date): Invite | null {
  const { state } = invite;
  if (!("since" in state) || !isStale(state.since, now)) return null;
  switch (state.status) {
    case "booting":
      return withState(invite, { status: "invited", lastError: null });
    case "resetting":
      return withState(invite, { status: "active", startedAt: state.startedAt, bootedAt: null, workspace: null, lastError: null });
    case "submitting":
      return withState(invite, {
        status: "active",
        startedAt: state.startedAt,
        bootedAt: state.bootedAt,
        workspace: state.workspace,
        lastError: null,
      });
  }
}

/** True for a booted workspace the candidate has not entered within its challenge's enter window. */
export function isUnattended(invite: Invite, now: Date, challenge: Pick<Challenge, "timeLimitMinutes">): invite is InviteIn<"active"> {
  const { state } = invite;
  if (state.status !== "active" || state.startedAt !== null || state.bootedAt === null) return false;
  return now.getTime() - Date.parse(state.bootedAt) >= enterWindowMsOf(challenge);
}

/** Gives up an unattended workspace: back to the start, with a message. The clock never ran. */
export function abandonUnattended(invite: InviteIn<"active">): InviteIn<"invited"> {
  return withState(invite, { status: "invited", lastError: UNATTENDED_MESSAGE });
}

export function beginBoot(invite: InviteIn<"invited">, now: Date): InviteIn<"booting"> {
  return withState(invite, { status: "booting", since: now.toISOString() });
}

/** The workspace is ready; the clock waits for the candidate's first entry (startClock). */
export function completeBoot(invite: InviteIn<"booting">, workspace: WorkspaceRef, now: Date): InviteIn<"active"> {
  return withState(invite, { status: "active", startedAt: null, bootedAt: now.toISOString(), workspace, lastError: null });
}

/** The candidate entered the workspace for the first time (browser or desktop editor): the clock starts. */
export function startClock(invite: InviteIn<"active">, now: Date): InviteIn<"active"> {
  return withState(invite, { ...invite.state, startedAt: now.toISOString(), lastError: null });
}

/** Entering failed (the sandbox could not be kept alive): the clock stays stopped, the candidate sees why. */
export function failEnter(invite: InviteIn<"active">, message: string): InviteIn<"active"> {
  return withState(invite, { ...invite.state, lastError: message });
}

export function failBoot(invite: InviteIn<"booting">, message: string): InviteIn<"invited"> {
  return withState(invite, { status: "invited", lastError: message });
}

export function beginReset(invite: InviteIn<"active">, now: Date): InviteIn<"resetting"> {
  const { startedAt, workspace } = invite.state;
  return withState(invite, { status: "resetting", startedAt, since: now.toISOString(), previous: workspace });
}

/** The clock keeps running (or keeps waiting for the first entry): startedAt carries over unchanged. */
export function completeReset(invite: InviteIn<"resetting">, workspace: WorkspaceRef, now: Date): InviteIn<"active"> {
  return withState(invite, {
    status: "active",
    startedAt: invite.state.startedAt,
    bootedAt: now.toISOString(),
    workspace,
    lastError: null,
  });
}

export function failReset(invite: InviteIn<"resetting">, message: string): InviteIn<"active"> {
  return withState(invite, {
    status: "active",
    startedAt: invite.state.startedAt,
    bootedAt: null,
    workspace: null,
    lastError: message,
  });
}

export function beginSubmit(invite: InviteIn<"active">, reason: SubmitReason, now: Date): InviteIn<"submitting"> {
  const { startedAt, bootedAt, workspace } = invite.state;
  return withState(invite, { status: "submitting", startedAt, bootedAt, since: now.toISOString(), reason, workspace });
}

export interface SubmitOutcome {
  readonly submission: Submission | null;
  readonly collectionError: string | null;
}

export function completeSubmit(
  invite: InviteIn<"submitting">,
  outcome: SubmitOutcome,
  now: Date,
): InviteIn<"submitted"> {
  return withState(invite, {
    status: "submitted",
    startedAt: invite.state.startedAt,
    submittedAt: now.toISOString(),
    reason: invite.state.reason,
    submission: outcome.submission,
    collectionError: outcome.collectionError,
    walkthrough: null,
    exploreStartedAt: null,
    questionSnapshot: null,
    reopen: null,
    walkthroughArchive: [],
  });
}

/**
 * The company reopened the video step (reopen-walkthrough.ts): a fresh explore clock, and the window until
 * `reopen.until`. The next walkthrough copies the assessment's questions afresh (a set aside one keeps its own).
 */
export function reopenWalkthroughStep(invite: InviteIn<"submitted">, reopen: ReopenWindow, archive: readonly ArchivedWalkthrough[]): InviteIn<"submitted"> {
  return withState(invite, { ...invite.state, walkthrough: null, exploreStartedAt: null, questionSnapshot: null, reopen, walkthroughArchive: [...archive] });
}

/** The questions kept from now on: the ones already copied, else a copy of `questions`. */
const snapshotOf = (invite: InviteIn<"submitted">, questions: readonly ChallengeQuestion[]) =>
  invite.state.questionSnapshot ?? questions.map(({ text, answerSeconds }) => ({ text, answerSeconds }));

/**
 * The record page opened for the first time: the explore clock starts, and the assessment's questions
 * are copied onto the invite, so its answers keep their questions whatever Setup does next.
 * Callers check it has not started yet.
 */
export function startExplore(invite: InviteIn<"submitted">, now: Date, questions: readonly ChallengeQuestion[]): InviteIn<"submitted"> {
  return withState(invite, { ...invite.state, exploreStartedAt: now.toISOString(), questionSnapshot: snapshotOf(invite, questions) });
}

/**
 * Records a step of the video walkthrough; everything else about the submission stays. `questions`
 * (what the step was checked against) are copied when no copy exists yet: a walkthrough whose record
 * page opened by an older version keeps them from its next step on.
 */
export function withWalkthrough(invite: InviteIn<"submitted">, walkthrough: Walkthrough, questions: readonly ChallengeQuestion[] | null = null): InviteIn<"submitted"> {
  const questionSnapshot = questions === null ? invite.state.questionSnapshot : snapshotOf(invite, questions);
  return withState(invite, { ...invite.state, walkthrough, questionSnapshot });
}

/** Collection failed but the workspace still runs: back to active so the submit can be retried. */
export function revertSubmit(invite: InviteIn<"submitting">, message: string): InviteIn<"active"> {
  return withState(invite, {
    status: "active",
    startedAt: invite.state.startedAt,
    bootedAt: invite.state.bootedAt,
    workspace: invite.state.workspace,
    lastError: message,
  });
}
