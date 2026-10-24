"use client";

import { type ReactNode, useRef } from "react";
import { useScrollEdges } from "../../use-scroll-edges.ts";
import { classNames } from "./class-names.ts";

interface TableWrapProps {
  readonly children: ReactNode;
  /** Classes on the outer wrap, which the pages style (borders, background). */
  readonly className?: string;
  /** The bar under the table, outside the part that scrolls (a `TableFooter`). */
  readonly footer?: ReactNode;
}

/**
 * The box around an edge-to-edge table. The table scrolls sideways inside it on a narrow screen, and
 * a fade at the edge that hides more columns says so (`data-more-start`, `data-more-end`).
 */
export function TableWrap({ children, className, footer }: TableWrapProps) {
  const box = useRef<HTMLDivElement>(null);
  const edges = useScrollEdges(box);
  return (
    <div className={classNames("ui-table-wrap", className)}>
      <div className="ui-scroll" data-more-start={edges.hasMoreAtStart || undefined} data-more-end={edges.hasMoreAtEnd || undefined}>
        <div className="ui-scroll-box" ref={box}>
          {children}
        </div>
      </div>
      {footer}
    </div>
  );
}
