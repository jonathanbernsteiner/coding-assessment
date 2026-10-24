import Link from "next/link";
import { REVIEW_TABS, type ReviewTab, reviewPath } from "../../lib/server/review-page.ts";
import { CodeIcon, LayoutIcon, VideoIcon } from "../admin/board/board-icons.tsx";
import { REVIEW_TEXT } from "./texts.ts";

const TAB_ICONS: Readonly<Record<ReviewTab, () => React.JSX.Element>> = { overview: LayoutIcon, code: CodeIcon, video: VideoIcon };

interface ReviewTabsProps {
  readonly reviewId: string;
  readonly active: ReviewTab;
}

export function ReviewTabs({ reviewId, active }: ReviewTabsProps) {
  return (
    <nav className="dx-tabs" aria-label={REVIEW_TEXT.tabsLabel}>
      {REVIEW_TABS.map((tab) => {
        const Icon = TAB_ICONS[tab];
        return (
          <Link key={tab} href={reviewPath(reviewId, tab)} className="dx-tab" aria-current={tab === active ? "page" : undefined}>
            <Icon />
            {REVIEW_TEXT.tabs[tab]}
          </Link>
        );
      })}
    </nav>
  );
}
