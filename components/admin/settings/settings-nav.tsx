"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { activeSettingsSection, SETTINGS_NAV_SECTIONS } from "../../../lib/admin/settings.ts";

const NAV_LABEL = "Settings";

export function SettingsNav() {
  const active = activeSettingsSection(usePathname());
  return (
    <nav className="settings-nav" aria-label={NAV_LABEL}>
      <p className="settings-nav-label">{NAV_LABEL}</p>
      <ul>
        {SETTINGS_NAV_SECTIONS.map((section) => (
          <li key={section.id}>
            <Link className="settings-nav-link" href={section.href} aria-current={section.id === active ? "page" : undefined}>
              {/* data-label: the bold copy that keeps the width when the item becomes current (shell.css) */}
              <span className="settings-nav-text" data-label={section.label}>{section.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
