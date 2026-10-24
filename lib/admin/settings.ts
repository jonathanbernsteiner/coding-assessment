/** The Settings sections: the left sub-nav of /r/settings and their paths. Pure, no server imports (the nav is a client component). */
export const SETTINGS_PATH = "/r/settings";

export const SETTINGS_SECTION_IDS = ["team", "email", "notifications", "retention", "challenges"] as const;
export type SettingsSectionId = (typeof SETTINGS_SECTION_IDS)[number];

export interface SettingsSection {
  readonly id: SettingsSectionId;
  readonly label: string;
  readonly href: string;
}

const LABELS: Readonly<Record<SettingsSectionId, string>> = {
  team: "Team",
  email: "Email",
  notifications: "Notifications",
  retention: "Retention",
  challenges: "Challenges",
};

export const settingsPath = (id: SettingsSectionId) => `${SETTINGS_PATH}/${id}`;

export const SETTINGS_SECTIONS: readonly SettingsSection[] = SETTINGS_SECTION_IDS.map((id) => ({ id, label: LABELS[id], href: settingsPath(id) }));

/** Settings opens on its first section. */
export const SETTINGS_HOME = settingsPath(SETTINGS_SECTION_IDS[0]);

/** The section a path segment names; null for anything else. */
export function settingsSectionOf(raw: unknown): SettingsSection | null {
  return SETTINGS_SECTIONS.find((section) => section.id === raw) ?? null;
}

/** The section a pathname is in ("/r/settings/email/sender" is Email); null outside Settings. */
export function activeSettingsSection(pathname: string): SettingsSectionId | null {
  return SETTINGS_SECTIONS.find((section) => pathname === section.href || pathname.startsWith(`${section.href}/`))?.id ?? null;
}
