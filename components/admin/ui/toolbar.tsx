import type { HTMLAttributes, ReactNode } from "react";
import { classNames } from "./class-names.ts";

interface ToolbarProps extends HTMLAttributes<HTMLDivElement> {
  /** Controls pushed to the right edge, e.g. a view toggle. */
  readonly end?: ReactNode;
  readonly children: ReactNode;
}

/** The row under the topbar: search, Filter and the other small controls, padding 8 px 16 px, gap 8 px. */
export function Toolbar({ end, className, children, ...rest }: ToolbarProps) {
  return (
    <div {...rest} className={classNames("ui-toolbar", className)}>
      {children}
      {end === undefined ? null : <div className="ui-toolbar-end">{end}</div>}
    </div>
  );
}
