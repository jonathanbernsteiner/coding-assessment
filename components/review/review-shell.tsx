"use client";

import Link from "next/link";
import { type ReactNode, useEffect, useState } from "react";
import type { SwitcherEntry } from "../../lib/admin/review-switcher.ts";
import type { DecisionKey } from "../../lib/decisions/schema.ts";
import { LinkIcon, PanelRightIcon } from "../admin/board/board-icons.tsx";
import { copyText } from "../admin/copy-text.ts";
import { CloseIcon } from "../admin/ui/icons.tsx";
import { PageHeader } from "../admin/ui/page-header.tsx";
import { DecisionSelect } from "../decisions/decision-select.tsx";
import { ReviewSwitcher } from "./review-switcher.tsx";
import { REVIEW_TEXT } from "./texts.ts";

/** Remembered per browser: whether the context panel is open. */
const PANEL_KEY = "review_panel";
const NOTICE_MS = 1_500;

function readPanelState(): boolean {
  try {
    return window.localStorage.getItem(PANEL_KEY) !== "closed";
  } catch {
    return true;
  }
}

function writePanelState(isOpen: boolean): void {
  try {
    window.localStorage.setItem(PANEL_KEY, isOpen ? "open" : "closed");
  } catch {
    // A blocked storage only forgets the choice.
  }
}

/** Copies this page's address; says so for a moment. */
function CopyLinkButton({ path }: { readonly path: string }) {
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    if (notice === null) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);
  const copy = () => void copyText(`${window.location.origin}${path}`).then((isCopied) => setNotice(isCopied ? REVIEW_TEXT.linkCopied : REVIEW_TEXT.copyFailed));
  return (
    <>
      {notice === null ? null : <span className="review-notice" role="status">{notice}</span>}
      <button type="button" className="dx-icon-button" aria-label={REVIEW_TEXT.copyLink} title={REVIEW_TEXT.copyLink} onClick={copy}>
        <LinkIcon />
      </button>
    </>
  );
}

interface ReviewShellProps {
  readonly reviewId: string;
  readonly name: string;
  readonly path: string;
  readonly submissionsHref: string;
  readonly decision: DecisionKey;
  /** The other submitted candidates, for the switcher. */
  readonly others: readonly SwitcherEntry[];
  /** The summary card, tabs and the open tab. */
  readonly children: ReactNode;
  /** The Feedback panel: decision, verdicts and history. */
  readonly panel: ReactNode;
}

export function ReviewShell({ reviewId, name, path, submissionsHref, decision, others, children, panel }: ReviewShellProps) {
  const [isPanelOpen, setPanelOpen] = useState(true);
  useEffect(() => setPanelOpen(readPanelState()), []);
  const toggle = () => {
    writePanelState(!isPanelOpen);
    setPanelOpen(!isPanelOpen);
  };
  const breadcrumbs = [
    { label: REVIEW_TEXT.submissions, href: submissionsHref },
    { label: name, chip: <ReviewSwitcher name={name} others={others} /> },
  ];
  const actions = (
    <>
      <DecisionSelect reviewId={reviewId} name={name} decision={decision} className="decision-select--topbar" />
      <CopyLinkButton path={path} />
      <button type="button" className="dx-icon-button" aria-label={isPanelOpen ? REVIEW_TEXT.panelClose : REVIEW_TEXT.panelOpen} aria-pressed={isPanelOpen} onClick={toggle}>
        <PanelRightIcon />
      </button>
      <Link href={submissionsHref} className="dx-icon-button" aria-label={REVIEW_TEXT.close} title={REVIEW_TEXT.close}>
        <CloseIcon />
      </Link>
    </>
  );
  return (
    <div className="dx-page review">
      <PageHeader breadcrumbs={breadcrumbs} actions={actions} />
      <div className="dx-detail" data-panel={isPanelOpen ? "open" : "closed"}>
        <div className="dx-body review-body">{children}</div>
        <aside className="dx-panel" aria-label={REVIEW_TEXT.panelTab}>
          <nav className="ui-tabs" aria-label={REVIEW_TEXT.panelTab}>
            <span className="ui-tab" aria-current="page">{REVIEW_TEXT.panelTab}</span>
          </nav>
          <div className="dx-panel-body">{panel}</div>
        </aside>
      </div>
    </div>
  );
}
