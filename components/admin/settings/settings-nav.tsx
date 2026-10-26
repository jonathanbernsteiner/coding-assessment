"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { activeSettingsSection, SETTINGS_SECTIONS } from "../../../lib/admin/settings.ts";

const NAV_LABEL = "Settings";

/**
 * The settings column beside the app sidebar: the label "Settings", then Individual, Team, Organisation,
 * Emails; the current one filled at medium weight, each label keeping that width so a
 * click moves no text.
 */
export function SettingsNav() {
  const active = activeSettingsSection(usePathname() ?? "");
  return (
    <nav className="settings-nav" aria-label={NAV_LABEL}>
      <p className="settings-nav-label">{NAV_LABEL}</p>
      <ul>
        {SETTINGS_SECTIONS.map((section) => (
          <li key={section.id}>
            <Link className="settings-nav-link" href={section.href} aria-current={section.id === active ? "page" : undefined}>
              <span className="settings-nav-text" data-label={section.label}>{section.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
