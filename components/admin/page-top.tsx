import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRightIcon } from "./board/board-icons.tsx";
import { NavTrigger } from "./shell/nav-trigger.tsx";
import "./admin-pages.css";

export interface Crumb {
  readonly label: string;
  readonly href: string;
}

interface PageTopProps {
  /** The parent crumbs, muted, each a link: "Roles" on a role's page. */
  readonly crumbs?: readonly Crumb[];
  /** The current crumb: the page name, or an entity chip (the candidate's name on a review). */
  readonly current?: ReactNode;
  /** True (default): the current crumb is the page's h1. False when the page has its own h1 in its body. */
  readonly isPageTitle?: boolean;
  /** Icon buttons and the one primary button, at the right. */
  readonly actions?: ReactNode;
}

const BREADCRUMB_LABEL = "Breadcrumb";

export function PageTop({ crumbs = [], current, isPageTitle = true, actions }: PageTopProps) {
  return (
    <header className="dx-topbar">
      <NavTrigger />
      <nav className="dx-crumbs" aria-label={BREADCRUMB_LABEL}>
        <ol>
          {crumbs.map((crumb) => (
            <li key={crumb.href} className="dx-crumb">
              <Link href={crumb.href}>{crumb.label}</Link>
              <ChevronRightIcon />
            </li>
          ))}
          {current === undefined || current === null ? null : (
            <li className="dx-crumb dx-crumb--current" aria-current="page">
              {isPageTitle ? <h1>{current}</h1> : <span>{current}</span>}
            </li>
          )}
        </ol>
      </nav>
      {actions === undefined ? null : <div className="dx-topbar-actions">{actions}</div>}
    </header>
  );
}

export function EntityChip({ icon, children }: { readonly icon?: ReactNode; readonly children: ReactNode }) {
  return (
    <span className="dx-entity">
      {icon}
      {children}
    </span>
  );
}

/** A count after a title: mono 12 px on a muted fill. */
export function CountPill({ children, title }: { readonly children: ReactNode; readonly title?: string }) {
  return (
    <span className="dx-count" title={title}>
      {children}
    </span>
  );
}

interface SectionLabelProps {
  readonly label: string;
  /** Right after the label: a count pill. */
  readonly badge?: ReactNode;
  /** At the right: an arrow link or a "+" button. */
  readonly action?: ReactNode;
}

export function SectionLabel({ label, badge, action }: SectionLabelProps) {
  return (
    <div className="dx-section-label">
      <h2>
        {label}
        {badge}
      </h2>
      {action}
    </div>
  );
}

interface DxCardProps {
  readonly title?: ReactNode;
  readonly icon?: ReactNode;
  readonly badge?: ReactNode;
  readonly actions?: ReactNode;
  readonly padding?: "md" | "none";
  readonly label?: string;
  readonly className?: string;
  readonly children: ReactNode;
}

export function DxCard({ title, icon, badge, actions, padding = "md", label, className, children }: DxCardProps) {
  const hasHead = title !== undefined || actions !== undefined;
  return (
    <section className={["dx-card", className].filter(Boolean).join(" ")} aria-label={label}>
      {hasHead ? (
        <div className="dx-card-head">
          <h2 className="dx-card-title">
            {icon}
            {title}
            {badge}
          </h2>
          {actions}
        </div>
      ) : null}
      <div className={padding === "none" ? "dx-card-body dx-card-body--flush" : "dx-card-body"}>{children}</div>
    </section>
  );
}
