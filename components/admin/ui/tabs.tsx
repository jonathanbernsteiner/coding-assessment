import Link from "next/link";

export interface TabItem {
  readonly id: string;
  readonly label: string;
  readonly href: string;
  readonly count?: number;
}

interface TabsProps {
  /** Names the tab bar for screen readers, e.g. "Review sections". */
  readonly label: string;
  readonly items: readonly TabItem[];
  readonly activeId: string;
}

/** A row of link tabs; the page's URL picks the tab, so it works without JavaScript. */
export function Tabs({ label, items, activeId }: TabsProps) {
  return (
    <nav className="ui-tabs" aria-label={label}>
      {items.map((item) => (
        <Link key={item.id} href={item.href} className="ui-tab" aria-current={item.id === activeId ? "page" : undefined}>
          {item.label}
          {item.count === undefined ? null : <span className="ui-tab-count">{item.count}</span>}
        </Link>
      ))}
    </nav>
  );
}
