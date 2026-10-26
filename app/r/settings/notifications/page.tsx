import { redirect } from "next/navigation";
import { SETTINGS_PATH } from "../../../../lib/admin/settings.ts";

/** The old Notifications page: no team notices any more. */
export default function NotificationsSettingsRedirect() {
  redirect(SETTINGS_PATH);
}
