/**
 * The candidate history: an append-only log of what happened to one invite. Every event carries a
 * key that names the fact it records (invited, booted:<time>, ...), so logging the same fact twice,
 * live or by the backfill, stores it once.
 */
import { z } from "zod";
import { DECISIONS } from "../decisions/schema.ts";
import { inviteTokenSchema, MAX_EXTENSION_DAYS, MAX_EXTENSION_REASON_LENGTH, MAX_REOPEN_REASON_LENGTH, MAX_WITHDRAW_REASON_LENGTH, MIN_EXTENSION_DAYS, SUBMIT_REASONS } from "../invite/schema.ts";
import { MAX_NOTE_LENGTH, VERDICT_DECISIONS } from "../verdicts/schema.ts";
import { actorSchema } from "./actor.ts";

const MAX_KEY_LENGTH = 300;
const isoDate = z.iso.datetime();

const base = {
  token: inviteTokenSchema,
  key: z.string().min(1).max(MAX_KEY_LENGTH),
  at: isoDate,
  /** The team member who did it; null for the candidate, the system, or when nobody knows (backfill, CLI). */
  actor: actorSchema.nullable(),
  /** Rebuilt from the invite's stored timestamps after the fact, not logged when it happened. */
  backfilled: z.boolean().default(false),
};

const plain = <T extends string>(type: T) => z.object({ ...base, type: z.literal(type) });

const reopened = {
  until: isoDate,
  reason: z.string().max(MAX_REOPEN_REASON_LENGTH),
  /** True when the candidate was emailed about it. */
  isEmailed: z.boolean(),
};
const namedEmail = z.object({ name: z.string(), email: z.string() });

export const inviteEventSchema = z.discriminatedUnion("type", [
  plain("invited"),
  plain("email_sent"),
  plain("email_resent"),
  plain("link_copied"),
  z.object({
    ...base,
    type: z.literal("deadline_extended"),
    days: z.number().int().min(MIN_EXTENSION_DAYS).max(MAX_EXTENSION_DAYS),
    reason: z.string().max(MAX_EXTENSION_REASON_LENGTH),
    /** The deadline before; null when unknown (backfilled). */
    from: isoDate.nullable(),
    to: isoDate,
  }),
  plain("removed"),
  plain("workspace_booted"),
  plain("first_entry"),
  z.object({ ...base, type: z.literal("submitted"), reason: z.enum(SUBMIT_REASONS) }),
  plain("walkthrough_started"),
  plain("walkthrough_finished"),
  plain("transcribed"),
  /** A reviewer's note saved (lib/verdicts); events from an older version also carry the Yes or No given then. */
  z.object({
    ...base,
    type: z.literal("verdict"),
    decision: z.enum(VERDICT_DECISIONS).optional(),
    note: z.string().max(MAX_NOTE_LENGTH),
    /** True when the reviewer changed a note they had written before. */
    isEdit: z.boolean(),
  }),
  /** The team's Pending / Advance / Reject on the submission (lib/decisions). */
  z.object({ ...base, type: z.literal("decision"), decision: z.enum(DECISIONS) }),
  /** "Record the walkthrough again": the video step reopened until `until`. */
  z.object({ ...base, type: z.literal("walkthrough_reopened"), ...reopened }),
  /** "Ask for the missing video": the same window, with the incomplete-assessment email. */
  z.object({ ...base, type: z.literal("missing_video_requested"), ...reopened }),
  z.object({ ...base, type: z.literal("withdrawn"), reason: z.string().max(MAX_WITHDRAW_REASON_LENGTH) }),
  /** The invitation sent again from "Remind all". */
  plain("reminded"),
  z.object({ ...base, type: z.literal("details_changed"), from: namedEmail, to: namedEmail }),
  plain("feedback_generated"),
  /** Bulk uploaded, waiting for "Invite all". */
  plain("uploaded"),
]);
export type InviteEvent = z.infer<typeof inviteEventSchema>;
export type InviteEventType = InviteEvent["type"];
/** What callers build; the schema fills `backfilled` in when left out. */
export type NewInviteEvent = z.input<typeof inviteEventSchema>;

/** Ascending by time. Sorting is stable, so events of the same moment keep the order they were stored in. */
export function byTime(a: InviteEvent, b: InviteEvent): number {
  return Date.parse(a.at) - Date.parse(b.at);
}
