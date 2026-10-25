import Link from "next/link";
import { activeSettingsSection, SETTINGS_NAV_GROUPS, type SettingsSection, type SettingsSectionId } from "../../../lib/admin/settings.ts";
import { SETTINGS_ICONS } from "../shell/nav-icons.tsx";
import { ChevronLeftIcon } from "../ui/icons.tsx";

const TEXT = { label: "Settings", back: "Back to app" } as const;

interface SettingsNavProps {
  readonly pathname: string;
  /** Where "Back to app" goes: the app's first page. */
  readonly backHref: string;
}

function SectionLink({ section, active }: { readonly section: SettingsSection; readonly active: SettingsSectionId | null }) {
  const SectionIcon = SETTINGS_ICONS[section.id];
  return (
    <Link className="admin-nav-item" href={section.href} aria-current={section.id === active ? "page" : undefined} title={section.label}>
      <SectionIcon />
      {/* data-label: the bold copy that keeps the width when the item becomes current (shell.css) */}
      <span className="admin-nav-label" data-label={section.label}>{section.label}</span>
    </Link>
  );
}

export function SettingsNav({ pathname, backHref }: SettingsNavProps) {
  const active = activeSettingsSection(pathname);
  return (
    <nav className="admin-nav admin-nav--settings" aria-label={TEXT.label}>
      <Link className="admin-nav-item admin-nav-back" href={backHref} title={TEXT.back}>
        <ChevronLeftIcon />
        <span className="admin-nav-label" data-label={TEXT.back}>{TEXT.back}</span>
      </Link>
      {SETTINGS_NAV_GROUPS.map((group) => (
        <div key={group.label} className="admin-nav-section">
          <p className="admin-nav-group">{group.label}</p>
          <ul>
            {group.sections.map((section) => (
              <li key={section.id}>
                <SectionLink section={section} active={active} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
