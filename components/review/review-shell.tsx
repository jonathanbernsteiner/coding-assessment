"use client";

import { type ReactNode, useEffect, useState } from "react";
import { LinkIcon, PanelRightIcon, UserIcon } from "../admin/board/board-icons.tsx";
import { copyText } from "../admin/copy-text.ts";
import { type Crumb, EntityChip, PageTop } from "../admin/page-top.tsx";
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
  readonly name: string;
  readonly path: string;
  readonly submissionsHref: string;
  /** The summary card, tabs and the open tab. */
  readonly children: ReactNode;
  /** The context panel: verdicts and history. */
  readonly panel: ReactNode;
}

/** The review page's frame: crumbs "Submissions › <name>", copy link and the panel toggle, the body beside the context panel. */
export function ReviewShell({ name, path, submissionsHref, children, panel }: ReviewShellProps) {
  const [isPanelOpen, setPanelOpen] = useState(true);
  useEffect(() => setPanelOpen(readPanelState()), []);
  const toggle = () => {
    writePanelState(!isPanelOpen);
    setPanelOpen(!isPanelOpen);
  };
  const crumbs: readonly Crumb[] = [{ label: REVIEW_TEXT.submissions, href: submissionsHref }];
  const actions = (
    <>
      <CopyLinkButton path={path} />
      <button type="button" className="dx-icon-button" aria-label={isPanelOpen ? REVIEW_TEXT.panelClose : REVIEW_TEXT.panelOpen} aria-pressed={isPanelOpen} onClick={toggle}>
        <PanelRightIcon />
      </button>
    </>
  );
  return (
    <div className="dx-page review">
      <PageTop crumbs={crumbs} current={<EntityChip icon={<UserIcon />}>{name}</EntityChip>} actions={actions} />
      <div className="dx-detail" data-panel={isPanelOpen ? "open" : "closed"}>
        <div className="dx-body review-body">{children}</div>
        <aside className="dx-panel" aria-label={REVIEW_TEXT.panelTab}>
          <nav className="dx-tabs" aria-label={REVIEW_TEXT.panelTab}>
            <span className="dx-tab" aria-current="page">{REVIEW_TEXT.panelTab}</span>
          </nav>
          <div className="dx-panel-body">{panel}</div>
        </aside>
      </div>
    </div>
  );
}
