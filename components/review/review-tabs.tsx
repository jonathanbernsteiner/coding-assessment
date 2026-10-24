import { REVIEW_TABS, type ReviewTab, reviewPath } from "../../lib/server/review-page.ts";
import { Tabs } from "../admin/ui/tabs.tsx";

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
  const items = REVIEW_TABS.map((tab) => ({ id: tab, label: TAB_LABELS[tab], href: reviewPath(reviewId, tab) }));
  return <Tabs label="Review sections" items={items} activeId={active} />;
}
