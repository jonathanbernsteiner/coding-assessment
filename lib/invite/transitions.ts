/**
 * Pure state transitions of an invite. Each returns a new invite with the version raised by one;
 * none touches storage or sandboxes. The services decide when to apply them.
 */
import type { Walkthrough } from "../walkthrough/schema.ts";
import type { Invite, InviteIn, InviteState, Submission, SubmitReason, WorkspaceRef } from "./schema.ts";

/** A boot, reset or submit claim older than this is treated as crashed and may be retried. */
export const OPERATION_STALE_MS = 5 * 60_000;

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
      return withState(invite, { status: "active", startedAt: state.startedAt, workspace: null, lastError: null });
    case "submitting":
      return withState(invite, {
        status: "active",
        startedAt: state.startedAt,
        workspace: state.workspace,
        lastError: null,
      });
  }
}

export function beginBoot(invite: InviteIn<"invited">, now: Date): InviteIn<"booting"> {
  return withState(invite, { status: "booting", since: now.toISOString() });
}

/** The clock starts here: once the workspace is ready. */
export function completeBoot(invite: InviteIn<"booting">, workspace: WorkspaceRef, now: Date): InviteIn<"active"> {
  return withState(invite, { status: "active", startedAt: now.toISOString(), workspace, lastError: null });
}

export function failBoot(invite: InviteIn<"booting">, message: string): InviteIn<"invited"> {
  return withState(invite, { status: "invited", lastError: message });
}

export function beginReset(invite: InviteIn<"active">, now: Date): InviteIn<"resetting"> {
  const { startedAt, workspace } = invite.state;
  return withState(invite, { status: "resetting", startedAt, since: now.toISOString(), previous: workspace });
}

/** The clock keeps running: startedAt carries over unchanged. */
export function completeReset(invite: InviteIn<"resetting">, workspace: WorkspaceRef): InviteIn<"active"> {
  return withState(invite, { status: "active", startedAt: invite.state.startedAt, workspace, lastError: null });
}

export function failReset(invite: InviteIn<"resetting">, message: string): InviteIn<"active"> {
  return withState(invite, {
    status: "active",
    startedAt: invite.state.startedAt,
    workspace: null,
    lastError: message,
  });
}

export function beginSubmit(invite: InviteIn<"active">, reason: SubmitReason, now: Date): InviteIn<"submitting"> {
  const { startedAt, workspace } = invite.state;
  return withState(invite, { status: "submitting", startedAt, since: now.toISOString(), reason, workspace });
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
  });
}

/** Records a step of the video walkthrough; everything else about the submission stays. */
export function withWalkthrough(invite: InviteIn<"submitted">, walkthrough: Walkthrough): InviteIn<"submitted"> {
  return withState(invite, { ...invite.state, walkthrough });
}

/** Collection failed but the workspace still runs: back to active so the submit can be retried. */
export function revertSubmit(invite: InviteIn<"submitting">, message: string): InviteIn<"active"> {
  return withState(invite, {
    status: "active",
    startedAt: invite.state.startedAt,
    workspace: invite.state.workspace,
    lastError: message,
  });
}
