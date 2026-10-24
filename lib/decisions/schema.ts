/** The team's decision on one submission: Pending (the default), Advance or Reject. It changes no status and emails nobody. */
import { z } from "zod";
import { actorSchema } from "../history/actor.ts";
import { inviteTokenSchema } from "../invite/schema.ts";

export const DECISIONS = ["pending", "advance", "reject"] as const;
export type DecisionKey = (typeof DECISIONS)[number];
export const DEFAULT_DECISION: DecisionKey = "pending";
export const DECISION_LABELS: Readonly<Record<DecisionKey, string>> = { pending: "Pending", advance: "Advance", reject: "Reject" };

const DECISION_MESSAGE = "Choose Pending, Advance or Reject.";
const isoDate = z.iso.datetime();

/** What the Decision dropdown sends, checked at the boundary. */
export const decisionInputSchema = z.enum(DECISIONS, DECISION_MESSAGE);

/** A stored decision. A submission without one is Pending. */
export const decisionRecordSchema = z.object({
  token: inviteTokenSchema,
  decision: decisionInputSchema,
  /** The team member who last set it. */
  decidedBy: actorSchema,
  decidedAt: isoDate,
  /** Raised by one on every saved change; saves compare it, like a verdict's. */
  version: z.number().int().positive(),
});
export type DecisionRecord = z.infer<typeof decisionRecordSchema>;
