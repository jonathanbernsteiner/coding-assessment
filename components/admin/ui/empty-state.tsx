import type { ReactNode } from "react";
import { classNames } from "./class-names.ts";

interface EmptyStateProps {
  readonly title: string;
  readonly text?: string;
  /** One button or link: the next step, if there is one. */
  readonly action?: ReactNode;
  readonly icon?: ReactNode;
  /** "box": the dashed box of a list area (default); "centred": plain, for a whole page or tab. */
  readonly variant?: "box" | "centred";
}

/** What an empty list, table or column says instead of nothing. */
export function EmptyState({ title, text, action, icon, variant = "box" }: EmptyStateProps) {
  return (
    <div className={classNames("ui-empty", variant === "centred" && "ui-empty--centred")}>
      {icon === undefined ? null : <span className="ui-empty-icon">{icon}</span>}
      <p className="ui-empty-title">{title}</p>
      {text === undefined ? null : <p className="ui-empty-text">{text}</p>}
      {action}
    </div>
  );
}
