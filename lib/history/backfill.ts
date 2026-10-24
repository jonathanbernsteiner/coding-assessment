/** History for invites made before it existed, rebuilt from what they store. Safe to run again. */
import type { Invite } from "../invite/schema.ts";
import { ALL_INVITE_STATUSES } from "../invite/stage.ts";
import type { Stores } from "../storage/stores.ts";
import type { TranscriptRecord } from "../transcription/record.ts";
import { eventsBetween, transcribedEvent } from "./derive.ts";
import type { NewInviteEvent } from "./events.ts";

/**
 * Every fact the stored invite and its transcript still show, marked backfilled. Lossy by nature:
 * only the last email, the current extension (old deadline unknown) and the current workspace remain.
 */
export function backfillEvents(invite: Invite, record: TranscriptRecord | null): readonly NewInviteEvent[] {
  const transcribed = record === null ? null : transcribedEvent(record);
  const events = transcribed === null ? eventsBetween(null, invite, null) : [...eventsBetween(null, invite, null), transcribed];
  return events.map((event) => ({ ...event, backfilled: true }));
}

export interface BackfillResult {
  readonly invites: number;
  /** New events; facts already in the history (same key) are skipped. */
  readonly added: number;
}

export async function backfillHistory(stores: Pick<Stores, "invites" | "transcripts" | "events">): Promise<BackfillResult> {
  const [invites, records] = await Promise.all([stores.invites.listByStatus(ALL_INVITE_STATUSES), stores.transcripts.list()]);
  const byToken = new Map(records.map((record) => [record.token, record]));
  const added = await stores.events.append(invites.flatMap((invite) => backfillEvents(invite, byToken.get(invite.token) ?? null)));
  return { invites: invites.length, added };
}
