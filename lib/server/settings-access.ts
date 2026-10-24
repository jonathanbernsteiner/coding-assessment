/** Who may open and change the settings pages, in one place; the settings store for this request. */
import { type SettingsSectionId, settingsPath } from "../admin/settings.ts";
import { loadConfig } from "../config.ts";
import type { SettingsRepository } from "../settings/repository.ts";
import { createSettingsRepository } from "../settings/store.ts";
import { hasReviewerSession, requireReviewer } from "./reviewer-session.ts";

/** For a settings page: the login page first when there is no session. */
export async function requireSettingsPage(section: SettingsSectionId): Promise<void> {
  await requireReviewer(settingsPath(section));
}

/** For a settings action: whether this request may change settings. */
export async function canEditSettings(): Promise<boolean> {
  return hasReviewerSession();
}

export function settingsRepository(): SettingsRepository {
  return createSettingsRepository(loadConfig().storage);
}
