"use client";

import Link from "next/link";
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import type { ReviewWalk } from "../../lib/review/list-context.ts";
import { LinkIcon, PanelRightIcon } from "../admin/board/board-icons.tsx";
import { copyText } from "../admin/copy-text.ts";
import { EntityChip } from "../admin/ui/entity-chip.tsx";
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

interface ReviewShellProps {
  readonly name: string;
  readonly path: string;
  /** Close: the list the reviewer came from, its filters intact (lib/review/list-context.ts). */
  readonly closeHref: string;
  readonly walk: ReviewWalk;
  /** The header, the stat tiles, the tabs and the open tab. */
  readonly children: ReactNode;
  /** The Feedback panel's content: the decision and the notes. */
  readonly panel: ReactNode;
}

export function ReviewShell({ name, path, closeHref, walk, children, panel }: ReviewShellProps) {
  const frame = useRef<HTMLDivElement>(null);
  const { isOpen, width, toggle, edge } = useReviewPanel(frame);
  const breadcrumbs = [{ label: REVIEW_TEXT.submissions, href: closeHref }, { label: name, chip: <EntityChip icon={<UserIcon />}>{name}</EntityChip> }];
  const actions = (
    <>
      <ReviewNav walk={walk} />
      <CopyLinkButton path={path} />
      <Link href={closeHref} className="dx-icon-button" aria-label={REVIEW_TEXT.close} title={REVIEW_TEXT.close}>
        <CloseIcon />
      </Link>
      <span className="review-topbar-divider" aria-hidden="true" />
      <button type="button" className="dx-icon-button" aria-label={isOpen ? REVIEW_TEXT.panelClose : REVIEW_TEXT.panelOpen} title={isOpen ? REVIEW_TEXT.panelClose : REVIEW_TEXT.panelOpen} aria-pressed={isOpen} onClick={toggle}>
        <PanelRightIcon />
      </button>
    </>
  );
  const style = { [PANEL_WIDTH_VAR]: `${width}px` } as CSSProperties;
  return (
    <div className="dx-page review" ref={frame} style={style} data-panel={isOpen ? "open" : "closed"}>
      <div className="review-main">
        <PageHeader breadcrumbs={breadcrumbs} actions={actions} isCrumbHeading={false} />
        <div className="dx-body review-body">{children}</div>
      </div>
      <aside className="review-panel" aria-label={REVIEW_TEXT.panelTitle} hidden={!isOpen}>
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
        </header>
        <div className="review-panel-body">{panel}</div>
      </aside>
    </div>
  );
}
