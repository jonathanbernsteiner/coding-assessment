/**
 * Which history events a saved change stands for, read off the invite before and after it. Pure.
 * `before` is null for a new invite, and for the backfill, which then gets every fact the stored
 * invite still shows. Company events carry the acting team member; candidate events never do.
 */
import { hasStatus, type Invite } from "../invite/schema.ts";
import type { TranscriptRecord } from "../transcription/record.ts";
import type { Walkthrough } from "../walkthrough/schema.ts";
import type { Actor } from "./actor.ts";
import type { NewInviteEvent } from "./events.ts";

type Maybe = NewInviteEvent | null;

const bootedAtOf = (invite: Invite | null) => (invite !== null && "bootedAt" in invite.state ? invite.state.bootedAt : null);
const startedAtOf = (invite: Invite | null) => (invite !== null && "startedAt" in invite.state ? invite.state.startedAt : null);
const walkthroughOf = (invite: Invite | null): Walkthrough | null => (invite !== null && hasStatus(invite, "submitted") ? invite.state.walkthrough : null);
const isSubmitted = (invite: Invite | null) => invite !== null && hasStatus(invite, "submitted");

function emailEvent(before: Invite | null, after: Invite, actor: Actor | null): Maybe {
  const previous = before?.emailedAt ?? null;
  if (after.emailedAt === null || after.emailedAt === previous) return null;
  const type = previous === null ? "email_sent" : "email_resent";
  return { token: after.token, type, key: `email:${after.emailedAt}`, at: after.emailedAt, actor };
}

function extensionEvent(before: Invite | null, after: Invite, actor: Actor | null): Maybe {
  const { extension } = after;
  if (extension === null || extension.at === before?.extension?.at) return null;
  const { days, reason, at } = extension;
  return { token: after.token, type: "deadline_extended", key: `extended:${at}`, at, actor, days, reason, from: before?.deadline ?? null, to: after.deadline };
}

function companyEvents(before: Invite | null, after: Invite, actor: Actor | null): readonly Maybe[] {
  const { token } = after;
  const isRemoved = after.removedAt !== null && (before?.removedAt ?? null) === null;
  return [
    before === null ? { token, type: "invited", key: "invited", at: after.createdAt, actor } : null,
    emailEvent(before, after, actor),
    extensionEvent(before, after, actor),
    isRemoved && after.removedAt !== null ? { token, type: "removed", key: "removed", at: after.removedAt, actor } : null,
  ];
}

function submittedEvent(before: Invite | null, after: Invite): Maybe {
  if (isSubmitted(before) || !hasStatus(after, "submitted")) return null;
  return { token: after.token, type: "submitted", key: "submitted", at: after.state.submittedAt, actor: null, reason: after.state.reason };
}

function walkthroughEvents(before: Invite | null, after: Invite): readonly Maybe[] {
  const previous = walkthroughOf(before);
  const current = walkthroughOf(after);
  if (current === null) return [];
  const { token } = after;
  const isFinished = current.status === "submitted" && previous?.status !== "submitted" && current.submittedAt !== null;
  return [
    previous === null ? { token, type: "walkthrough_started", key: "walkthrough_started", at: current.recordedAt, actor: null } : null,
    isFinished && current.submittedAt !== null ? { token, type: "walkthrough_finished", key: "walkthrough_finished", at: current.submittedAt, actor: null } : null,
  ];
}

function candidateEvents(before: Invite | null, after: Invite): readonly Maybe[] {
  const { token } = after;
  const booted = bootedAtOf(after);
  const started = startedAtOf(after);
  return [
    booted !== null && booted !== bootedAtOf(before) ? { token, type: "workspace_booted", key: `booted:${booted}`, at: booted, actor: null } : null,
    started !== null && startedAtOf(before) === null ? { token, type: "first_entry", key: "first_entry", at: started, actor: null } : null,
    submittedEvent(before, after),
    ...walkthroughEvents(before, after),
  ];
}

/** The events between two stored versions of one invite, in no particular order. */
export function eventsBetween(before: Invite | null, after: Invite, actor: Actor | null): readonly NewInviteEvent[] {
  return [...companyEvents(before, after, actor), ...candidateEvents(before, after)].filter((event): event is NewInviteEvent => event !== null);
}

/** A finished transcription run, once per run. */
export function transcribedEvent(record: TranscriptRecord): NewInviteEvent | null {
  if (record.status !== "ready") return null;
  return { token: record.token, type: "transcribed", key: `transcribed:${record.runId}`, at: record.finishedAt ?? record.startedAt, actor: null };
}
