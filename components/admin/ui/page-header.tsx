import Link from "next/link";
import type { ReactNode } from "react";
import { BackIcon } from "./icons.tsx";

interface PageHeaderProps {
  readonly title: string;
  readonly subtitle?: ReactNode;
  /** Status or count chips next to the title. */
  readonly chips?: ReactNode;
  /** The page's buttons, primary last. */
  readonly actions?: ReactNode;
  readonly back?: { readonly href: string; readonly label: string };
}

/** The top of every admin page: back link, title with chips, one subtitle line, actions on the right. */
export function PageHeader({ title, subtitle, chips, actions, back }: PageHeaderProps) {
  return (
    <header className="ui-page-header">
      {back === undefined ? null : (
        <Link className="ui-back" href={back.href}>
          <BackIcon />
          {back.label}
        </Link>
      )}
      <div className="ui-page-header-row">
        <div className="ui-page-heading">
          <div className="ui-page-title">
            <h1>{title}</h1>
            {chips}
          </div>
          {subtitle === undefined ? null : <p className="ui-page-subtitle">{subtitle}</p>}
        </div>
        {actions === undefined ? null : <div className="ui-page-actions">{actions}</div>}
      </div>
    </header>
  );
}
