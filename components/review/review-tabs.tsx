import Link from "next/link";
import { REVIEW_TABS, type ReviewTab, reviewPath } from "../../lib/server/review-page.ts";

const TAB_LABELS: Readonly<Record<ReviewTab, string>> = {
  overview: "Overview",
  code: "Code",
  video: "Video walkthrough",
};

interface ReviewTabsProps {
  readonly reviewId: string;
  readonly active: ReviewTab;
}

export function ReviewTabs({ reviewId, active }: ReviewTabsProps) {
  return (
    <nav className="tabs" aria-label="Review sections">
      {REVIEW_TABS.map((tab) => (
        <Link key={tab} href={reviewPath(reviewId, tab)} className="tab" aria-current={tab === active ? "page" : undefined}>
          {TAB_LABELS[tab]}
        </Link>
      ))}
    </nav>
  );
}
