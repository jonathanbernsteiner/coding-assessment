"use client";

import { type MouseEvent, type ReactNode, useEffect, useState } from "react";
import { MEDIA_MESSAGES } from "../../lib/media/messages.ts";
import type { QueueStatus } from "../../lib/walkthrough/client/send-queue.ts";

/** The upload usually ends unseen; past this the done view says it is still saving. */
const SLOW_FINISH_MS = 3_000;

export const FINISHING_TEXT = { saving: "Saving the last part of your recording…" } as const;

interface FinishingViewProps {
  /** The done page's view: what the candidate sees from the click on Finish recording on. */
  readonly children: ReactNode;
  readonly uploads: QueueStatus;
  readonly sends: QueueStatus;
  /** A link of the done view clicked before the upload ended: followed once it has. */
  readonly onHold: (href: string) => void;
}

/**
 * Finish recording opens the done screen at once, while the last parts of
 * the recording go up behind it; nothing is ever dropped. A line shows only when that takes over 3 s
 * or a send has to retry. A link clicked meanwhile waits for the upload instead of leaving the page.
 */
export function FinishingView({ children, uploads, sends, onHold }: FinishingViewProps) {
  const [isSlow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_FINISH_MS);
    return () => clearTimeout(timer);
  }, []);
  const isRetrying = uploads.isRetrying || sends.isRetrying;
  const note = isRetrying ? (uploads.isRetrying ? MEDIA_MESSAGES.uploadRetrying : MEDIA_MESSAGES.sendRetrying) : isSlow ? FINISHING_TEXT.saving : null;

  const holdLinks = (event: MouseEvent<HTMLDivElement>) => {
    const link = (event.target as HTMLElement).closest("a");
    if (link === null || !link.href.startsWith(window.location.origin)) return;
    event.preventDefault();
    setSlow(true);
    onHold(link.href);
  };

  return (
    <div className="finishing-view" onClickCapture={holdLinks}>
      {children}
      {note === null ? null : (
        <p className={isRetrying ? "error finishing-note" : "muted finishing-note"} role="status">
          {note}
        </p>
      )}
    </div>
  );
}
