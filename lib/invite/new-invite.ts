import type { Challenge } from "../challenges/schema.ts";
import { inviteDeadline } from "./deadline.ts";
import { INVITE_TOKEN_BYTES, type Invite, type NewInviteInput } from "./schema.ts";

export function newInviteToken(): string {
  // Web Crypto (Node and browsers alike): node:crypto here would land in every client bundle that imports the board.
  return Array.from(globalThis.crypto.getRandomValues(new Uint8Array(INVITE_TOKEN_BYTES)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** A fresh invite: not started, deadline the challenge's deadlineDays out at 11:59 PM PT. */
export function buildInvite(input: NewInviteInput, challenge: Pick<Challenge, "deadlineDays"> & Partial<Pick<Challenge, "desktopEditors">>, now: Date, token: string = newInviteToken()): Invite {
  return {
    token,
    challengeId: input.challengeId,
    name: input.name,
    email: input.email,
    createdAt: now.toISOString(),
    deadline: inviteDeadline(now, challenge.deadlineDays).toISOString(),
    version: 0,
    state: { status: "invited", lastError: null },
    emailedAt: null,
    extension: null,
    removedAt: null,
    isTest: false,
    source: "email_invite",
    section: null,
    withdrawn: null,
    feedback: null,
    desktopEditors: challenge.desktopEditors ?? true,
  };
}

/** The link the candidate opens. */
export function candidateLink(appBaseUrl: string, token: string): string {
  return new URL(`/c/${token}`, appBaseUrl).toString();
}
