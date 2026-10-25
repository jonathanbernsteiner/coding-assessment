import type { Metadata } from "next";
import { NotificationSettingsForm } from "../../../../components/settings/notification-settings-form.tsx";
import { SETTINGS_TEXT } from "../../../../components/settings/texts.ts";
import { mailSetup } from "../../../../lib/mail/setup.ts";
import { loadDeliveryLog } from "../../../../lib/notifications/delivery-log.ts";
import { loadNotificationSettings } from "../../../../lib/notifications/settings.ts";
import { notificationViewOf } from "../../../../lib/notifications/view.ts";
import { requireSettingsPage, settingsRepository, teamContacts } from "../../../../lib/server/settings-access.ts";
import { secretKeySetup } from "../../../../lib/settings/secret-box.ts";
import "../settings-forms.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Notifications" };

/** Notifications: which events, which team emails, which Slack webhook; Save and Send test. */
export default async function NotificationSettingsPage() {
  const { canEdit } = await requireSettingsPage("notifications");
  const repository = settingsRepository();
  const [settings, team, delivery] = await Promise.all([loadNotificationSettings(repository), teamContacts(), loadDeliveryLog(repository)]);
  const view = notificationViewOf(settings);
  return (
    <>
      <h1 className="dx-settings-title">{SETTINGS_TEXT.notifications.title}</h1>
      <p className="settings-intro">{SETTINGS_TEXT.notifications.intro}</p>
      <NotificationSettingsForm saved={view} team={team} delivery={delivery} canEdit={canEdit} isMailReady={mailSetup().isReady} isSlackReady={secretKeySetup().isReady} />
    </>
  );
}
