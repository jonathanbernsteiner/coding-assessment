import type { ReactNode } from "react";
import { classNames } from "./class-names.ts";

interface CardProps {
  readonly title?: string;
  /** A 16 px icon before the title. */
  readonly icon?: ReactNode;
  /** A count pill right after the title, e.g. "46" on Recent Submissions (a `CountPill`). */
  readonly badge?: ReactNode;
  /** Buttons, a text link or a menu at the right of the title. */
  readonly actions?: ReactNode;
  /** "none" for a table or a list that runs edge to edge. */
  readonly padding?: "md" | "none";
  readonly as?: "section" | "article" | "div";
  readonly label?: string;
  readonly className?: string;
  readonly children: ReactNode;
}

interface CardTitleProps {
  readonly title: string;
  readonly icon: ReactNode;
  readonly badge: ReactNode;
}

function CardTitle({ title, icon, badge }: CardTitleProps) {
  const hasBadge = badge !== undefined && badge !== null;
  const hasIcon = icon !== undefined && icon !== null;
  if (!hasBadge && !hasIcon) return <h2 className="ui-card-title">{title}</h2>;
  return (
    <span className="ui-card-titles">
      {icon}
      <h2 className="ui-card-title">{title}</h2>
      {badge}
    </span>
  );
}

/** A white panel with a 0.5 px border and 2 px corners: the one container for grouped content. */
export function Card({ title, icon, badge, actions, padding = "md", as: Tag = "section", label, className, children }: CardProps) {
  const hasHead = title !== undefined || actions !== undefined;
  return (
    <Tag className={classNames("ui-card", className)} aria-label={label}>
      {hasHead ? (
        <div className="ui-card-head">
          {title === undefined ? <span /> : <CardTitle title={title} icon={icon} badge={badge} />}
          {actions}
        </div>
      ) : null}
      <div className={padding === "none" ? "ui-card-body ui-card-body--flush" : "ui-card-body"}>{children}</div>
    </Tag>
  );
}
