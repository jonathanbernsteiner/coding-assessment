/** A reviewer's verdict on one submission: Yes or No with a short note. */
import { z } from "zod";
import { actorSchema } from "../history/actor.ts";
import { inviteTokenSchema } from "../invite/schema.ts";

export const VERDICT_DECISIONS = ["yes", "no"] as const;
export type VerdictDecision = (typeof VERDICT_DECISIONS)[number];
export const VERDICT_LABELS: Readonly<Record<VerdictDecision, string>> = { yes: "Yes", no: "No" };

export const MAX_VERDICT_NOTE_LENGTH = 500;
export const NOTE_REQUIRED_MESSAGE = "Add a short note to say why it is a No.";
const DECISION_MESSAGE = "Choose Yes or No.";
const NOTE_TOO_LONG_MESSAGE = `Keep the note under ${MAX_VERDICT_NOTE_LENGTH} characters.`;

const isoDate = z.iso.datetime();
const noteSchema = z.string(NOTE_TOO_LONG_MESSAGE).trim().max(MAX_VERDICT_NOTE_LENGTH, NOTE_TOO_LONG_MESSAGE);
const decisionSchema = z.enum(VERDICT_DECISIONS, DECISION_MESSAGE);

/** A No always says why; a Yes may. */
const hasNoteForNo = (verdict: { readonly decision: VerdictDecision; readonly note: string }) => verdict.decision === "yes" || verdict.note.length > 0;
const noteIssue = { message: NOTE_REQUIRED_MESSAGE, path: ["note"] };

export const verdictSchema = z
  .object({
    token: inviteTokenSchema,
    /** Who gave it. Only they may change it; each reviewer has their own. */
    reviewer: actorSchema,
    decision: decisionSchema,
    note: noteSchema,
    createdAt: isoDate,
    updatedAt: isoDate,
    /** Raised by one on every saved change; saves compare it, like an invite's version. */
    version: z.number().int().positive(),
  })
  .refine(hasNoteForNo, noteIssue);
export type Verdict = z.infer<typeof verdictSchema>;

/** The verdict form on the review page, checked at the boundary with the messages it shows. */
export const verdictFormSchema = z
  .object({
    decision: decisionSchema,
    note: noteSchema.default(""),
  })
  .refine(hasNoteForNo, noteIssue);
export type VerdictForm = z.infer<typeof verdictFormSchema>;
