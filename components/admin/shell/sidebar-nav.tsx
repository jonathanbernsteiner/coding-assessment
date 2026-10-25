import Link from "next/link";
import type { NavId, NavItem } from "../../../lib/admin/sidebar.ts";
import { NAV_ICONS } from "./nav-icons.tsx";

interface SidebarNavProps {
  readonly items: readonly NavItem[];
  readonly activeId: NavId | null;
  /** Names the list for screen readers ("Main"). */
  readonly label: string;
}

function NavEntry({ item, isActive }: { readonly item: NavItem; readonly isActive: boolean }) {
  const Icon = NAV_ICONS[item.id];
  const content = (
    <>
      <Icon />
      <span className="admin-nav-label">{item.label}</span>
    </>
  );
  if (item.href === null) {
    return (
      <span className="admin-nav-item" aria-disabled="true" title={item.label}>
        {content}
      </span>
    );
  }
  return (
    // prefetch: the whole page, not only its loading state, so a click shows the page at once.
    <Link className="admin-nav-item" href={item.href} prefetch={true} aria-current={isActive ? "page" : undefined} title={item.label}>
      {content}
    </Link>
  );
}

/** A list of sidebar items, 36 px each with a 16 px icon; the current section filled, pages not built yet greyed. */
export function SidebarNav({ items, activeId, label }: SidebarNavProps) {
  return (
    <nav className="admin-nav" aria-label={label}>
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <NavEntry item={item} isActive={item.id === activeId} />
          </li>
        ))}
      </ul>
    </nav>
  );
}
