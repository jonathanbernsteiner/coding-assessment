/** Who hears about submissions and walkthroughs: per event on or off, team emails, one Slack webhook (sealed). */
import { z } from "zod";
import { logError } from "../log.ts";
import { readForSave } from "../settings/read-for-save.ts";
import type { SettingsRepository } from "../settings/repository.ts";
import { sealSecret } from "../settings/secret-box.ts";
import { SettingsInputError } from "../settings/errors.ts";
import { isSlackWebhookUrl, webhookHint } from "./slack.ts";
import { MAX_RECIPIENTS, NOTIFICATION_MESSAGES } from "./texts.ts";

const MAX_WEBHOOK_INPUT = 500;
/** Bound into the sealed webhook, so it opens only as a Slack webhook. */
export const SLACK_SECRET_PURPOSE = "notifications.slack-webhook";
const NOTIFICATIONS_KEY = "notifications";


const storedSchema = z.object({
  events: z.object({ submitted: z.boolean(), walkthroughDone: z.boolean() }),
  recipients: z.array(z.email()).max(MAX_RECIPIENTS),
  /** The webhook sealed with SETTINGS_ENCRYPTION_KEY, and the few characters the page may show. */
  slack: z.object({ sealed: z.string().min(1), hint: z.string() }).nullable(),
});
export type NotificationSettings = z.infer<typeof storedSchema>;

/** Both events on, nobody to tell: nothing is sent until the owner adds an email or a webhook. */
export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = { events: { submitted: true, walkthroughDone: true }, recipients: [], slack: null };

const unique = (emails: readonly string[]): readonly string[] => [...new Set(emails)];

export const notificationFormSchema = z.object({
  submitted: z.boolean(),
  walkthroughDone: z.boolean(),
  /** Team members' emails (Settings > Team), each once. */
  recipients: z
    .array(z.string(NOTIFICATION_MESSAGES.recipients).trim().toLowerCase().pipe(z.email(NOTIFICATION_MESSAGES.recipients)), NOTIFICATION_MESSAGES.recipients)
    .transform(unique)
    .pipe(z.array(z.string()).max(MAX_RECIPIENTS, NOTIFICATION_MESSAGES.tooManyRecipients)),
  /** Empty keeps the saved webhook; a URL replaces it. */
  slackWebhook: z
    .string(NOTIFICATION_MESSAGES.slackUrl)
    .trim()
    .max(MAX_WEBHOOK_INPUT, NOTIFICATION_MESSAGES.slackUrl)
    .refine((value) => value === "" || isSlackWebhookUrl(value), NOTIFICATION_MESSAGES.slackUrl),
});
export type NotificationForm = z.infer<typeof notificationFormSchema>;

/** The saved settings, or the defaults. A broken document is logged and treated as never saved. */
export async function loadNotificationSettings(settings: SettingsRepository): Promise<NotificationSettings> {
  const stored = await settings.read(NOTIFICATIONS_KEY);
  if (stored === null) return DEFAULT_NOTIFICATION_SETTINGS;
  const parsed = storedSchema.safeParse(stored);
  if (parsed.success) return parsed.data;
  logError("Stored notification settings are invalid; using the defaults", parsed.error);
  return DEFAULT_NOTIFICATION_SETTINGS;
}

/**
 * What a save builds on: the stored settings exactly, the defaults only when nothing was saved. Refuses
 * (SettingsInputError) when the document cannot be read, so a save never drops the sealed webhook or the
 * recipients it could not read (lib/settings/read-for-save.ts).
 */
export function readNotificationSettingsForSave(settings: SettingsRepository): Promise<NotificationSettings> {
  return readForSave(settings, NOTIFICATIONS_KEY, (stored) => storedSchema.safeParse(stored).data ?? null, DEFAULT_NOTIFICATION_SETTINGS);
}

function slackOf(current: NotificationSettings, webhook: string, key: Buffer | null): NotificationSettings["slack"] {
  if (webhook === "") return current.slack;
  if (key === null) throw new SettingsInputError(NOTIFICATION_MESSAGES.slackNeedsKey);
  return { sealed: sealSecret(webhook, key, SLACK_SECRET_PURPOSE), hint: webhookHint(webhook) };
}

/**
 * The settings after a saved form: a new object, the webhook sealed. `teamEmails` are the people
 * on the team now; anyone else is refused. `key` is null when sealing is not set up.
 */
export function withForm(current: NotificationSettings, form: NotificationForm, teamEmails: readonly string[], key: Buffer | null): NotificationSettings {
  if (form.recipients.some((email) => !teamEmails.includes(email))) throw new SettingsInputError(NOTIFICATION_MESSAGES.recipients);
  return {
    events: { submitted: form.submitted, walkthroughDone: form.walkthroughDone },
    recipients: [...form.recipients],
    slack: slackOf(current, form.slackWebhook, key),
  };
}

export async function saveNotificationSettings(settings: SettingsRepository, next: NotificationSettings): Promise<NotificationSettings> {
  const valid = storedSchema.parse(next);
  await settings.write(NOTIFICATIONS_KEY, valid);
  return valid;
}
