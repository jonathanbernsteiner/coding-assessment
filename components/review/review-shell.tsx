"use client";

import Link from "next/link";
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import type { ReviewWalk } from "../../lib/review/list-context.ts";
import { LinkIcon, PanelRightIcon } from "../admin/board/board-icons.tsx";
import { copyText } from "../admin/copy-text.ts";
import { EntityChip } from "../admin/ui/entity-chip.tsx";
import { useShellRoom } from "../admin/shell/shell-room.ts";
import { CloseIcon, UserIcon } from "../admin/ui/icons.tsx";
import { PageHeader } from "../admin/ui/page-header.tsx";
import { ReviewNav } from "./review-nav.tsx";
import { REVIEW_TEXT } from "./texts.ts";
import { PANEL_MAX_WIDTH, PANEL_MIN_WIDTH, PANEL_WIDTH_VAR, useReviewPanel } from "./use-review-panel.ts";

const NOTICE_MS = 1_500;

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

/**
 * The walk as this page opened: a decision taken here can move the candidate in a list
 * sorted by Status or Decision, so the refresh that follows changes neither the arrows nor "n / N";
 * another candidate or tab (a new `path`) takes the new walk.
 */
function useHeldWalk(walk: ReviewWalk, path: string): ReviewWalk {
  const [held, setHeld] = useState({ path, walk });
  if (held.path === path) return held.walk;
  setHeld({ path, walk });
  return walk;
}

interface ReviewShellProps {
  readonly name: string;
  readonly path: string;
  /** Close: the list the reviewer came from, its filters intact (lib/review/list-context.ts); a test run's Test runs tab. */
  readonly closeHref: string;
  /** The first crumb: "Submissions", or "Test runs" for a test run. */
  readonly crumbLabel?: string;
  readonly walk: ReviewWalk;
  /** The header, the stat tiles, the tabs and the open tab. */
  readonly children: ReactNode;
  /** The Feedback panel's content: the decision and the notes; null on the Feedback tab, which holds them (no panel, no toggle). */
  readonly panel: ReactNode | null;
}

/**
 * The topbar with the crumbs "Submissions › <name>", previous / next, copy link, close and (set apart) the
 * panel toggle; the body; at the right the Feedback panel at full height, resized by dragging its left edge
 * (width and open state remembered), its 48 px header level with the topbar; with too little room for a 640
 * px main column beside it, it lays over the page with its own ×.
 */
export function ReviewShell({ name, path, closeHref, crumbLabel = REVIEW_TEXT.submissions, walk, children, panel }: ReviewShellProps) {
  const frame = useRef<HTMLDivElement>(null);
  const heldWalk = useHeldWalk(walk, path);
  const { isShown, isPhone, isOverlay, width, toggle, closePanel, edge } = useReviewPanel(frame);
  const hasPanel = panel !== null;
  const isOpen = hasPanel && isShown;
  // An open panel tells the shell its width: on a narrow window the sidebar steps down to its rail; with still too little room it lays over the page.
  useShellRoom(isOpen && !isPhone ? width : 0, toggle);
  // The drawer and the laid-over panel cover the page: Escape closes them.
  const isOver = (isPhone || isOverlay) && isOpen;
  useEffect(() => {
    if (!isOver) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closePanel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOver, closePanel]);
  const toggleLabel = isShown ? REVIEW_TEXT.panelClose : REVIEW_TEXT.panelOpen;
  const breadcrumbs = [{ label: crumbLabel, href: closeHref }, { label: name, chip: <EntityChip icon={<UserIcon />}>{name}</EntityChip> }];
  const actions = (
    <>
      <ReviewNav walk={heldWalk} />
      <CopyLinkButton path={path} />
      <Link href={closeHref} className="dx-icon-button" aria-label={REVIEW_TEXT.close} title={REVIEW_TEXT.close}>
        <CloseIcon />
      </Link>
      {hasPanel ? (
        <>
          <span className="review-topbar-divider" aria-hidden="true" />
          <button type="button" className="dx-icon-button review-panel-toggle" aria-label={toggleLabel} title={toggleLabel} aria-pressed={isShown} onClick={toggle}>
            <PanelRightIcon />
            {/* On a phone the toggle names what it opens: the panel is a drawer there. */}
            <span className="review-panel-toggle-label" aria-hidden="true">{REVIEW_TEXT.panelTitle}</span>
          </button>
        </>
      ) : null}
    </>
  );
  const style = { [PANEL_WIDTH_VAR]: `${width}px` } as CSSProperties;
  return (
    <div className="dx-page review" ref={frame} style={style} data-panel={isOpen ? "open" : "closed"} data-drawer={isPhone && isOpen ? "open" : undefined} data-overlay={isOverlay && isOpen ? "open" : undefined}>
      <div className="review-main">
        <PageHeader breadcrumbs={breadcrumbs} actions={actions} isCrumbHeading={false} />
        <div className="dx-body review-body">{children}</div>
      </div>
      {isPhone && isOpen ? <div className="review-panel-backdrop" aria-hidden="true" onClick={closePanel} /> : null}
      {hasPanel ? (
        <aside className="review-panel" aria-label={REVIEW_TEXT.panelTitle} hidden={!isShown}>
          {/* The edge: a click closes the panel. */}
          <div
            className="review-panel-edge"
            role="separator"
            aria-orientation="vertical"
            aria-label={REVIEW_TEXT.panelEdge}
            aria-valuemin={PANEL_MIN_WIDTH}
            aria-valuemax={PANEL_MAX_WIDTH}
            aria-valuenow={width}
            title={REVIEW_TEXT.panelEdgeHint}
            tabIndex={0}
            onPointerDown={edge.onPointerDown}
            onKeyDown={edge.onKeyDown}
          />
          <header className="review-panel-head">
            <h2>{REVIEW_TEXT.panelTitle}</h2>
            {isPhone || isOverlay ? (
              <button type="button" className="dx-icon-button review-panel-close" aria-label={REVIEW_TEXT.panelClose} onClick={closePanel}>
                <CloseIcon />
              </button>
            ) : null}
          </header>
          <div className="review-panel-body">{panel}</div>
        </aside>
      ) : null}
    </div>
  );
}
