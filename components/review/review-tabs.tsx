import { REVIEW_TABS, type ReviewList, type ReviewTab, reviewPath } from "../../lib/review/tabs.ts";
import { CodeIcon, LayoutIcon, VideoIcon } from "../admin/board/board-icons.tsx";
import { Tabs } from "../admin/ui/tabs.tsx";
import { PromptsIcon } from "./ai-prompts/prompts-icons.tsx";
import { TimelineIcon } from "./review-icons.tsx";
import { REVIEW_TEXT } from "./texts.ts";

const TAB_ICONS: Readonly<Record<ReviewTab, () => React.JSX.Element>> = { overview: LayoutIcon, prompts: PromptsIcon, code: CodeIcon, video: VideoIcon, timeline: TimelineIcon };

interface ReviewTabsProps {
  readonly reviewId: string;
  readonly active: ReviewTab;
  /** The list the reviewer came from, kept on every tab link. */
  readonly list: ReviewList;
}

export function ReviewTabs({ reviewId, active, list }: ReviewTabsProps) {
  const items = REVIEW_TABS.map((tab) => {
    const Icon = TAB_ICONS[tab];
    return { id: tab, label: REVIEW_TEXT.tabs[tab], href: reviewPath(reviewId, tab, { list }), icon: <Icon /> };
  });
  return <Tabs label={REVIEW_TEXT.tabsLabel} items={items} activeId={active} />;
}
