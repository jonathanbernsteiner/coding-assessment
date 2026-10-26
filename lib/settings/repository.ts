/** Company settings: one stored document per area, read and replaced whole. The owner is the only writer. */
/** Keys match the settings table's check (`^[a-z][a-z_]{0,39}$`). */
/** Notifications kept its rows in the table; nothing reads them. "security" holds the two-factor rule. */
export const SETTINGS_KEYS = ["email", "organisation", "security"] as const;
export type SettingsKey = (typeof SETTINGS_KEYS)[number];

export interface SettingsRepository {
  /** The stored document, unparsed (each area checks its own shape), or null when never saved. */
  read(key: SettingsKey): Promise<unknown>;
  /** Replaces the document; the last save wins. */
  write(key: SettingsKey, data: unknown): Promise<void>;
}
