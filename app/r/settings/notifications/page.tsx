import { PageHeader } from "../../../../components/admin/ui/page-header.tsx";
import { NotificationSettingsForm } from "../../../../components/settings/notification-settings-form.tsx";
import { SETTINGS_TEXT } from "../../../../components/settings/texts.ts";
import { mailSetup } from "../../../../lib/mail/setup.ts";
import { loadNotificationSettings } from "../../../../lib/notifications/settings.ts";
import { notificationViewOf } from "../../../../lib/notifications/view.ts";
import { requireSettingsPage, settingsRepository, teamContacts } from "../../../../lib/server/settings-access.ts";
import { secretKeySetup } from "../../../../lib/settings/secret-box.ts";
import "../settings-forms.css";

export const dynamic = "force-dynamic";

/** Notifications: which events, which team emails, which Slack webhook; Save and Send test. */
export default async function NotificationSettingsPage() {
  const { canEdit } = await requireSettingsPage("notifications");
  const [settings, team] = await Promise.all([loadNotificationSettings(settingsRepository()), teamContacts()]);
  const view = notificationViewOf(settings);
  return (
    <>
      <PageHeader title={SETTINGS_TEXT.notifications.title} subtitle={SETTINGS_TEXT.notifications.intro} />
      <NotificationSettingsForm saved={view} team={team} canEdit={canEdit} isMailReady={mailSetup().isReady} isSlackReady={secretKeySetup().isReady} />
    </>
  );
}
