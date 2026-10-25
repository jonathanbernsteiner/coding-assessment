/**
 * What the last notice did on each channel, kept beside the settings so the Notifications page can
 * say "Slack refused the webhook on Oct 24" instead of the failure living only in the server log.
 * One document, replaced whole after every dispatch; a broken one reads as nothing recorded.
 */
import { z } from "zod";
import { logWarning } from "../log.ts";
import type { SettingsRepository } from "../settings/repository.ts";
import type { Channel, ChannelResult } from "./dispatch.ts";

const DELIVERY_KEY = "notification_delivery";
const MAX_DETAIL_LENGTH = 500;

const outcomeSchema = z.object({
  outcome: z.enum(["sent", "failed"]),
  /** The channel's line as the dispatch wrote it (never the webhook). */
  detail: z.string().max(MAX_DETAIL_LENGTH),
  at: z.iso.datetime(),
  /** True for the Send test button, false for a candidate's event. */
  isTest: z.boolean(),
});
export type DeliveryOutcome = z.infer<typeof outcomeSchema>;

const deliverySchema = z.object({
  email: outcomeSchema.nullable().default(null),
  slack: outcomeSchema.nullable().default(null),
});
export type DeliveryLog = z.infer<typeof deliverySchema>;

export const EMPTY_DELIVERY_LOG: DeliveryLog = { email: null, slack: null };

export async function loadDeliveryLog(settings: SettingsRepository): Promise<DeliveryLog> {
  const stored = await settings.read(DELIVERY_KEY);
  if (stored === null) return EMPTY_DELIVERY_LOG;
  const parsed = deliverySchema.safeParse(stored);
  if (parsed.success) return parsed.data;
  logWarning("Stored notification delivery log is unreadable; showing none", parsed.error);
  return EMPTY_DELIVERY_LOG;
}

/** The log after these results: a channel that was off keeps its last outcome. */
export function withResults(current: DeliveryLog, results: readonly ChannelResult[], at: Date, isTest: boolean): DeliveryLog {
  const entries = results
    .filter((result) => result.outcome !== "off")
    .map((result): [Channel, DeliveryOutcome] => [result.channel, { outcome: result.outcome === "sent" ? "sent" : "failed", detail: result.detail.slice(0, MAX_DETAIL_LENGTH), at: at.toISOString(), isTest }]);
  return { ...current, ...Object.fromEntries(entries) };
}

/** Writes the outcomes; a failing write is a warning, the notice itself already went (or did not). */
export async function recordDelivery(settings: SettingsRepository, results: readonly ChannelResult[], at: Date, isTest: boolean): Promise<void> {
  if (results.every((result) => result.outcome === "off")) return;
  try {
    const next = withResults(await loadDeliveryLog(settings), results, at, isTest);
    await settings.write(DELIVERY_KEY, deliverySchema.parse(next));
  } catch (error: unknown) {
    logWarning("Record the notification delivery outcome", error);
  }
}
