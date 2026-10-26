import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { NavTrigger } from "../shell/nav-trigger.tsx";
import { ChevronRightIcon } from "./icons.tsx";
import { UI_TEXT } from "./texts.ts";

export interface Breadcrumb {
  readonly label: string;
  /** A link for every crumb but the last; the last one is the page. */
  readonly href?: string;
  /** Shows the crumb as a chip (an `EntityChip` with the id or name) instead of plain text. */
  readonly chip?: ReactNode;
}

interface PageHeaderProps {
  /** The path to this page, the last crumb being the page itself: Submissions › Ada Lovelace. */
  readonly breadcrumbs?: readonly Breadcrumb[];
  /** The page's buttons at the right: icon buttons, then the primary action last. */
  readonly actions?: ReactNode;
  /** Before breadcrumbs: the page name; shown as the current crumb. Pages should move to `breadcrumbs`. */
  readonly title?: string;
  /** Before breadcrumbs: one muted line under the bar. */
  readonly subtitle?: ReactNode;
  /** Before breadcrumbs: chips after the current crumb. */
  readonly chips?: ReactNode;
  /** Before breadcrumbs: becomes the first crumb. */
  readonly back?: { readonly href: string; readonly label: string };
  /** False when the page's body carries its own h1 (the review page's large name): the current crumb is then plain text. */
  readonly isCrumbHeading?: boolean;
}


/** The crumbs a page gives, or the ones its old title and back link imply. */
function crumbsOf({ breadcrumbs, title, back }: Pick<PageHeaderProps, "breadcrumbs" | "title" | "back">): readonly Breadcrumb[] {
  if (breadcrumbs !== undefined) return breadcrumbs;
  const current = title === undefined ? [] : [{ label: title }];
  return back === undefined ? current : [{ label: back.label, href: back.href }, ...current];
}

function Crumb({ crumb, isCurrent, isHeading }: { readonly crumb: Breadcrumb; readonly isCurrent: boolean; readonly isHeading: boolean }) {
  const content = crumb.chip ?? crumb.label;
  if (isCurrent && isHeading) return <h1 className="ui-crumb ui-crumb--current">{content}</h1>;
  if (isCurrent) return <span className="ui-crumb ui-crumb--current" aria-current="page">{content}</span>;
  if (crumb.href === undefined) return <span className="ui-crumb">{content}</span>;
  return (
    <Link href={crumb.href} className="ui-crumb ui-crumb--link">
      {content}
    </Link>
  );
}

/** The 48 px topbar of every admin page: breadcrumbs at the left, the page's actions at the right; it stays at the top while the page scrolls, and on a phone starts with the menu button. */
export function PageHeader({ breadcrumbs, actions, title, subtitle, chips, back, isCrumbHeading = true }: PageHeaderProps) {
  const crumbs = crumbsOf({ breadcrumbs, title, back });
  const lastIndex = crumbs.length - 1;
  return (
    <>
      <header className="ui-topbar">
        <NavTrigger />
        <nav className="ui-breadcrumbs" aria-label={UI_TEXT.breadcrumb}>
          {crumbs.map((crumb, index) => (
            <Fragment key={`${crumb.label}-${index}`}>
              {index === 0 ? null : (
                <span className="ui-crumb-separator" aria-hidden="true">
                  <ChevronRightIcon />
                </span>
              )}
              <Crumb crumb={crumb} isCurrent={index === lastIndex} isHeading={isCrumbHeading} />
            </Fragment>
          ))}
          {chips === undefined ? null : <span className="ui-topbar-chips">{chips}</span>}
        </nav>
        {actions === undefined ? null : <div className="ui-topbar-actions">{actions}</div>}
      </header>
      {subtitle === undefined ? null : <p className="ui-page-lead">{subtitle}</p>}
    </>
  );
}
