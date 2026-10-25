import { redirect } from "next/navigation";
import { settingsPath } from "../../../../lib/admin/settings.ts";

/** The old Retention page: retention is set under Organisation now. */
export default function RetentionSettingsRedirect() {
  redirect(settingsPath("organisation"));
}
