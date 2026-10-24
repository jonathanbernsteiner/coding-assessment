import Link from "next/link";
import type { ReactNode } from "react";
import { CountPill } from "./count-pill.tsx";

export interface TabItem {
  readonly id: string;
  readonly label: string;
  readonly href: string;
  /** A count pill after the label. */
  readonly count?: number;
  /** A 16 px icon before the label. */
  readonly icon?: ReactNode;
}

interface TabsProps {
  /** Names the tab bar for screen readers, e.g. "Review sections". */
  readonly label: string;
  readonly items: readonly TabItem[];
  readonly activeId: string;
}

/** Underline tabs as link tabs; the page's URL picks the tab, so it works without JavaScript. */
export function Tabs({ label, items, activeId }: TabsProps) {
  return (
    <nav className="ui-tabs" aria-label={label}>
      {items.map((item) => (
        <Link key={item.id} href={item.href} className="ui-tab" aria-current={item.id === activeId ? "page" : undefined}>
          {item.icon}
          {item.label}
          {item.count === undefined ? null : <CountPill count={item.count} className="ui-tab-count" />}
        </Link>
      ))}
    </nav>
  );
}
