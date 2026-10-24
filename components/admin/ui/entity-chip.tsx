import Link from "next/link";
import type { ReactNode } from "react";
import { classNames } from "./class-names.ts";

interface EntityChipProps {
  /** A 12 px icon before the text: the kind of thing (a person, a role, an id). */
  readonly icon?: ReactNode;
  /** Makes the chip a link, e.g. to the candidate's review. */
  readonly href?: string;
  /** Shown on hover: the full text when it is cut. */
  readonly title?: string;
  readonly className?: string;
  readonly children: ReactNode;
}

/** An id or a name in a table cell or a breadcrumb: white, a 1 px inset ring, 12 px 500, 20 px tall. */
export function EntityChip({ icon, href, title, className, children }: EntityChipProps) {
  const content = (
    <>
      {icon}
      <span className="ui-entity-text">{children}</span>
    </>
  );
  if (href !== undefined) {
    return (
      <Link href={href} className={classNames("ui-entity", "ui-entity--link", className)} title={title}>
        {content}
      </Link>
    );
  }
  return (
    <span className={classNames("ui-entity", className)} title={title}>
      {content}
    </span>
  );
}
