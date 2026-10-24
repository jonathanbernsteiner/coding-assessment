import type { NotificationSettings } from "./settings.ts";

/** What the settings page may show of saved settings: never the webhook, only its hint. */
export interface NotificationView {
  readonly submitted: boolean;
  readonly walkthroughDone: boolean;
  readonly recipients: readonly string[];
  readonly slackHint: string | null;
}

export function notificationViewOf(settings: NotificationSettings): NotificationView {
  return {
    submitted: settings.events.submitted,
    walkthroughDone: settings.events.walkthroughDone,
    recipients: settings.recipients,
    slackHint: settings.slack?.hint ?? null,
  };
}
