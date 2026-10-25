import { redirect } from "next/navigation";
import { settingsPath } from "../../../../lib/admin/settings.ts";

/** The old Email page: everything it had lives on Emails now. */
export default function EmailSettingsRedirect() {
  redirect(settingsPath("emails"));
}
