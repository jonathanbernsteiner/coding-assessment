import Link from "next/link";
import type { ReviewWalk, WalkEntry } from "../../lib/review/list-context.ts";
import { ChevronLeftIcon, ChevronRightIcon } from "../admin/ui/icons.tsx";
import { REVIEW_TEXT } from "./texts.ts";

function Step({ entry, label, icon }: { readonly entry: WalkEntry | null; readonly label: string; readonly icon: React.JSX.Element }) {
  if (entry === null) {
    return (
      <span className="dx-icon-button review-nav-step" aria-disabled="true" aria-label={label} title={label}>
        {icon}
      </span>
    );
  }
  return (
    <Link href={entry.href} className="dx-icon-button review-nav-step" aria-label={`${label}: ${entry.name}`} title={`${label}: ${entry.name}`}>
      {icon}
    </Link>
  );
}

/**
 * Previous and next candidate with "3 / 12" between them: the
 * list the reviewer came from, in its order and filter (lib/review/list-context.ts). Left out when the
 * open candidate is in no list.
 */
export function ReviewNav({ walk }: { readonly walk: ReviewWalk }) {
  const { position, total, listTotal, previous, next } = walk;
  if (position === null) return null;
  // Say what is counted when the list holds candidates without a review (never started).
  const counted = listTotal > total ? REVIEW_TEXT.positionCounted(total, listTotal) : null;
  const label = REVIEW_TEXT.positionLabel(position, total);
  return (
    <nav className="review-nav" aria-label={counted === null ? label : `${label}. ${counted}`} title={counted ?? undefined}>
      <Step entry={previous} label={REVIEW_TEXT.previous} icon={<ChevronLeftIcon />} />
      <span className="review-nav-position" aria-hidden="true">{REVIEW_TEXT.position(position, total)}</span>
      <Step entry={next} label={REVIEW_TEXT.next} icon={<ChevronRightIcon />} />
    </nav>
  );
}
