import { REVIEW_TABS, type ReviewTab, reviewPath } from "../../lib/review/tabs.ts";
import { CodeIcon, LayoutIcon, VideoIcon } from "../admin/board/board-icons.tsx";
import { Tabs } from "../admin/ui/tabs.tsx";
import { TimelineIcon } from "./review-icons.tsx";
import { REVIEW_TEXT } from "./texts.ts";

const TAB_ICONS: Readonly<Record<ReviewTab, () => React.JSX.Element>> = { overview: LayoutIcon, code: CodeIcon, video: VideoIcon, timeline: TimelineIcon };

interface ReviewTabsProps {
  readonly reviewId: string;
  readonly active: ReviewTab;
  /** The list the reviewer came from, kept on every tab link. */
  readonly from: string;
}

export function ReviewTabs({ reviewId, active, from }: ReviewTabsProps) {
  const items = REVIEW_TABS.map((tab) => {
    const Icon = TAB_ICONS[tab];
    return { id: tab, label: REVIEW_TEXT.tabs[tab], href: reviewPath(reviewId, tab, { from }), icon: <Icon /> };
  });
  return <Tabs label={REVIEW_TEXT.tabsLabel} items={items} activeId={active} />;
}
