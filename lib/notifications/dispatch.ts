/**
 * Tells the team about one event over the channels the owner set up: email to the chosen team
 * members (once email sending is on) and the Slack webhook. A channel that is not set up is
 * skipped quietly; a failing one is logged. Never throws.
 */
import { logWarning } from "../log.ts";
import { loadEmailSettings } from "../mail/email-settings.ts";
import type { Mailer } from "../mail/mailer.ts";
import type { SettingsRepository } from "../settings/repository.ts";
import { openSecret, SecretUnreadableError } from "../settings/secret-box.ts";
import type { TeamEvent } from "./events.ts";
import { type MessageOptions, slackText, teamEmail } from "./messages.ts";
import { loadNotificationSettings, type NotificationSettings, SLACK_SECRET_PURPOSE } from "./settings.ts";
import { recordDelivery } from "./delivery-log.ts";
import { NotificationSendError } from "./errors.ts";
import { NOTIFICATION_MESSAGES } from "./texts.ts";
import { postToSlack } from "./slack.ts";

export type Channel = "email" | "slack";
/** sent, off (not set up: nothing to do) or failed (set up, but it did not go out). */
export type ChannelOutcome = "sent" | "off" | "failed";

export interface ChannelResult {
  readonly channel: Channel;
  readonly outcome: ChannelOutcome;
  /** One line for the settings page. */
  readonly detail: string;
}

export interface NotifyDeps {
  readonly settings: SettingsRepository;
  /** Null until email sending is set up. */
  readonly mailer: Mailer | null;
  /** SETTINGS_ENCRYPTION_KEY; null when not set, which keeps Slack off. */
  readonly secretKey: Buffer | null;
  readonly fetch: typeof fetch;
  /** Who is on the team now: a chosen member who has left gets nothing. */
  readonly teamEmails: () => Promise<readonly string[]>;
}

export const CHANNEL_TEXT = {
  emailSent: (count: number) => `Email sent to ${count} team member${count === 1 ? "" : "s"}.`,
  emailOff: "Email sending is off until a sending domain is set up.",
  noRecipients: "No team members chosen for email.",
  emailFailed: "The email could not be sent. The server log has the details.",
  slackSent: "Posted to Slack.",
  noWebhook: "No Slack webhook saved.",
  slackOff: NOTIFICATION_MESSAGES.slackNeedsKey,
  slackUnreadable: "The saved Slack webhook can no longer be read. Paste it again.",
  slackFailed: "Slack did not take the message. Check the webhook; the server log has the details.",
} as const;

const result = (channel: Channel, outcome: ChannelOutcome, detail: string): ChannelResult => ({ channel, outcome, detail });

async function emailChannel(deps: NotifyDeps, settings: NotificationSettings, event: TeamEvent, options: MessageOptions): Promise<ChannelResult> {
  if (settings.recipients.length === 0) return result("email", "off", CHANNEL_TEXT.noRecipients);
  if (deps.mailer === null) return result("email", "off", CHANNEL_TEXT.emailOff);
  const { mailer } = deps;
  const team = await deps.teamEmails();
  const recipients = settings.recipients.filter((email) => team.includes(email));
  if (recipients.length === 0) return result("email", "off", CHANNEL_TEXT.noRecipients);
  const sender = await loadEmailSettings(deps.settings);
  const sends = await Promise.allSettled(recipients.map((to) => mailer.send(teamEmail(event, to, sender, options))));
  const failures = sends.filter((send) => send.status === "rejected");
  failures.forEach((failure) => logWarning("Notify the team by email", failure.reason));
  return failures.length === 0 ? result("email", "sent", CHANNEL_TEXT.emailSent(sends.length)) : result("email", "failed", CHANNEL_TEXT.emailFailed);
}

async function slackChannel(deps: NotifyDeps, settings: NotificationSettings, event: TeamEvent, options: MessageOptions): Promise<ChannelResult> {
  if (settings.slack === null) return result("slack", "off", CHANNEL_TEXT.noWebhook);
  if (deps.secretKey === null) return result("slack", "off", CHANNEL_TEXT.slackOff);
  try {
    await postToSlack(openSecret(settings.slack.sealed, deps.secretKey, SLACK_SECRET_PURPOSE), slackText(event, options), deps.fetch);
    return result("slack", "sent", CHANNEL_TEXT.slackSent);
  } catch (error: unknown) {
    logWarning("Notify the team on Slack", error);
    return result("slack", "failed", slackFailure(error));
  }
}

const NO_TEAM = /\b404\b.*no_team/;

/** Slack's answer in words the settings page can show: never the webhook, never a stack. */
function slackFailure(error: unknown): string {
  if (error instanceof SecretUnreadableError) return CHANNEL_TEXT.slackUnreadable;
  if (!(error instanceof NotificationSendError)) return CHANNEL_TEXT.slackFailed;
  if (NO_TEAM.test(error.message)) return NOTIFICATION_MESSAGES.slackGone;
  return NOTIFICATION_MESSAGES.slackRefused(error.message);
}

export interface DispatchOptions extends MessageOptions {
  /** Send even when the event is turned off (the Test button). */
  readonly ignoreToggle: boolean;
}

const LIVE: DispatchOptions = { isTest: false, ignoreToggle: false };

/**
 * Sends one event to every channel set up and records what each did for the settings page. Empty
 * when the event is turned off or the settings cannot be read. Never throws: a candidate's request
 * must not fail because Slack or email did.
 */
export async function dispatchTeamEvent(deps: NotifyDeps, event: TeamEvent, options: DispatchOptions = LIVE): Promise<readonly ChannelResult[]> {
  try {
    const settings = await loadNotificationSettings(deps.settings);
    if (!options.ignoreToggle && !settings.events[event.kind]) return [];
    const results = await Promise.all([emailChannel(deps, settings, event, options), slackChannel(deps, settings, event, options)]);
    await recordDelivery(deps.settings, results, new Date(), options.isTest);
    return results;
  } catch (error: unknown) {
    logWarning(`Notify the team (${event.kind})`, error);
    return [];
  }
}

/** The Test button: a sample submission to every channel, whatever the toggles say. */
export function sendTestNotification(deps: NotifyDeps, sample: TeamEvent): Promise<readonly ChannelResult[]> {
  return dispatchTeamEvent(deps, sample, { isTest: true, ignoreToggle: true });
}
