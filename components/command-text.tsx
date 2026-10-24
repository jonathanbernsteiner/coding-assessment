"use client";

import { Fragment, useRef } from "react";
import { useScrollEdges } from "./use-scroll-edges.ts";

const WORD_SEPARATOR = " ";

/**
 * The command word by word, each word unbreakable: a narrow box wraps only at the spaces (never
 * inside a flag such as `--ide` or the token), and a word wider than the box scrolls sideways in it,
 * with a fade at the edge that hides the rest (`data-more-start`, `data-more-end`). Selecting the
 * text gives the command back exactly, spaces included.
 */
export function CommandText({ command }: { readonly command: string }) {
  const box = useRef<HTMLElement>(null);
  const edges = useScrollEdges(box);
  return (
    <div className="command-scroll" data-more-start={edges.hasMoreAtStart || undefined} data-more-end={edges.hasMoreAtEnd || undefined}>
      <code className="command-text" ref={box}>
        {command.split(WORD_SEPARATOR).map((word, index) => (
          <Fragment key={index}>
            {index === 0 ? null : WORD_SEPARATOR}
            <span className="command-word">{word}</span>
          </Fragment>
        ))}
      </code>
    </div>
  );
}
