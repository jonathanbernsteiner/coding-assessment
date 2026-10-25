export const SETTINGS_PATH = "/r/settings";

export const SETTINGS_SECTION_IDS = ["individual", "team", "organisation", "emails", "notifications"] as const;
export type SettingsSectionId = (typeof SETTINGS_SECTION_IDS)[number];

export interface SettingsSection {
  readonly id: SettingsSectionId;
  readonly label: string;
  readonly href: string;
  /** Listed in the sub-nav; the others open by URL only. */
  readonly isInNav: boolean;
}

const LABELS: Readonly<Record<SettingsSectionId, string>> = {
  individual: "Individual",
  team: "Team",
  organisation: "Organisation",
  emails: "Emails",
  notifications: "Notifications",
};

const NAV_IDS: readonly SettingsSectionId[] = ["individual", "team", "organisation", "emails", "notifications"];

export const settingsPath = (id: SettingsSectionId) => `${SETTINGS_PATH}/${id}`;

export const SETTINGS_SECTIONS: readonly SettingsSection[] = SETTINGS_SECTION_IDS.map((id) => ({ id, label: LABELS[id], href: settingsPath(id), isInNav: NAV_IDS.includes(id) }));

/** The sub-nav's items, in order. */
export const SETTINGS_NAV_SECTIONS: readonly SettingsSection[] = SETTINGS_SECTIONS.filter((section) => section.isInNav);

export interface SettingsNavGroup {
  readonly label: string;
  readonly sections: readonly SettingsSection[];
}

const sectionsOf = (ids: readonly SettingsSectionId[]) => SETTINGS_NAV_SECTIONS.filter((section) => ids.includes(section.id));

export const SETTINGS_NAV_GROUPS: readonly SettingsNavGroup[] = [
  { label: "Account", sections: sectionsOf(["individual"]) },
  { label: "Workspace", sections: sectionsOf(["team", "organisation", "emails", "notifications"]) },
];

export const SETTINGS_HOME = settingsPath(SETTINGS_SECTION_IDS[0]);

/** The section a path segment names; null for anything else. */
export function settingsSectionOf(raw: unknown): SettingsSection | null {
  return SETTINGS_SECTIONS.find((section) => section.id === raw) ?? null;
}

/** The section a pathname is in ("/r/settings/emails/x" is Emails); null outside Settings. */
export function activeSettingsSection(pathname: string): SettingsSectionId | null {
  return SETTINGS_SECTIONS.find((section) => pathname === section.href || pathname.startsWith(`${section.href}/`))?.id ?? null;
}
