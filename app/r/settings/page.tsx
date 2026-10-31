import { redirect } from "next/navigation";
import { SETTINGS_HOME } from "../../../lib/admin/settings.ts";

/** Settings opens on its first section. */
export default function SettingsIndex() {
  redirect(SETTINGS_HOME);
}
