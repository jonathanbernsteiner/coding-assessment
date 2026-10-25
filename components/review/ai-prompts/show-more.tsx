"use client";

import { type ReactNode, useState } from "react";
import { PROMPTS_TEXT } from "./texts.ts";

interface ShowMoreProps {
  /** The server decides by the text's length and line breaks (lib/review/prompts-view.ts isLongText). */
  readonly isLong: boolean;
  readonly className: string;
  readonly children: ReactNode;
}

/** A long prompt or reply is cut after a few lines until "Show more"; the text itself is rendered on the server. */
export function ShowMore({ isLong, className, children }: ShowMoreProps) {
  const [isOpen, setOpen] = useState(false);
  const isCut = isLong && !isOpen;
  return (
    <div className="prompt-body">
      <div className={isCut ? `${className} prompt-cut` : className}>{children}</div>
      {isLong ? (
        <button type="button" className="prompt-more" aria-expanded={isOpen} onClick={() => setOpen(!isOpen)}>
          {isOpen ? PROMPTS_TEXT.showLess : PROMPTS_TEXT.showMore}
        </button>
      ) : null}
    </div>
  );
}
