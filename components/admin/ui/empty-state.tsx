import type { ReactNode } from "react";

interface EmptyStateProps {
  readonly title: string;
  readonly text?: string;
  /** One button or link: the next step, if there is one. */
  readonly action?: ReactNode;
  readonly icon?: ReactNode;
}

/** What an empty list, table or column says instead of nothing. */
export function EmptyState({ title, text, action, icon }: EmptyStateProps) {
  return (
    <div className="ui-empty">
      {icon === undefined ? null : <span className="ui-empty-icon">{icon}</span>}
      <p className="ui-empty-title">{title}</p>
      {text === undefined ? null : <p className="ui-empty-text">{text}</p>}
      {action}
    </div>
  );
}
