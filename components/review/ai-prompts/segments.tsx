import Link from "next/link";
import { CountPill } from "../../admin/ui/count-pill.tsx";

export interface Segment {
  readonly id: string;
  readonly label: string;
  readonly href: string;
  readonly count?: number;
}

interface SegmentsProps {
  readonly label: string;
  readonly items: readonly Segment[];
  readonly activeId: string;
  /** "tools" (with their prompt counts) or "sessions"; both are the same control. */
  readonly kind: "tools" | "sessions";
}

/** The AI chats tab's own choices below the page's tabs: Links, so the URL picks them and they work without JavaScript. */
export function Segments({ label, items, activeId, kind }: SegmentsProps) {
  return (
    <nav className={`segments prompts-segments prompts-segments--${kind}`} aria-label={label}>
      {items.map((item) => (
        <Link key={item.id} href={item.href} className="segment prompts-segment" aria-current={item.id === activeId ? "page" : undefined} scroll={false}>
          {item.label}
          {item.count === undefined ? null : <CountPill count={item.count} className="prompts-segment-count" />}
        </Link>
      ))}
    </nav>
  );
}
