"use client";

import { usePathname } from "next/navigation";
import { activeSettingsSection, SETTINGS_PATH, SETTINGS_SECTIONS } from "../../../lib/admin/settings.ts";
import { PageTop } from "../page-top.tsx";

const SETTINGS_LABEL = "Settings";

/** The topbar of every settings page: crumbs "Settings › <section>"; the section's own h1 sits in its body. */
export function SettingsTop() {
  const active = activeSettingsSection(usePathname());
  const section = SETTINGS_SECTIONS.find((candidate) => candidate.id === active) ?? null;
  return <PageTop crumbs={[{ label: SETTINGS_LABEL, href: SETTINGS_PATH }]} current={section?.label} isPageTitle={false} />;
}
