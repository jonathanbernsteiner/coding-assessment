"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { activeSettingsSection, SETTINGS_SECTIONS } from "../../../lib/admin/settings.ts";

/** The Settings sub-nav: one link per section, the current one marked. */
export function SettingsNav() {
  const active = activeSettingsSection(usePathname());
  return (
    <nav className="settings-nav" aria-label="Settings">
      <ul>
        {SETTINGS_SECTIONS.map((section) => (
          <li key={section.id}>
            <Link className="settings-nav-link" href={section.href} aria-current={section.id === active ? "page" : undefined}>
              {section.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
