import { type ListLocation, listHref } from "../../lib/submissions/location.ts";
import type { SubmissionsQuery } from "../../lib/submissions/params.ts";
import type { SubmissionsPage } from "../../lib/submissions/query.ts";
import { ButtonLink, buttonClass } from "../admin/ui/button.tsx";
import { SUBMISSIONS_TEXT as TEXT } from "./texts.ts";

interface PageLinkProps {
  readonly href: string | null;
  readonly rel: "prev" | "next";
  readonly label: string;
}

/** A small ghost button link, or the same button greyed out at either end. */
function PageLink({ href, rel, label }: PageLinkProps) {
  if (href === null) {
    return (
      <span className={buttonClass({ variant: "ghost", size: "sm" })} aria-disabled="true">
        {label}
      </span>
    );
  }
  return (
    <ButtonLink href={href} variant="ghost" size="sm" rel={rel}>
      {label}
    </ButtonLink>
  );
}

interface PaginationProps {
  readonly location: ListLocation;
  readonly query: SubmissionsQuery;
  readonly result: SubmissionsPage;
}

/** The table footer: "Showing 51–100 of 123", with Previous and Next once the rows take more than one page. */
export function Pagination({ location, query, result }: PaginationProps) {
  const hrefOf = (page: number) => listHref(location, { ...query, page });
  return (
    <nav className="submissions-footer" aria-label={TEXT.pages}>
      <span className="submissions-range">{TEXT.showing(result.from, result.to, result.total)}</span>
      {result.pageCount <= 1 ? null : (
        <div className="submissions-pages">
          <PageLink href={result.page === 1 ? null : hrefOf(result.page - 1)} rel="prev" label={TEXT.previous} />
          <PageLink href={result.page === result.pageCount ? null : hrefOf(result.page + 1)} rel="next" label={TEXT.next} />
        </div>
      )}
    </nav>
  );
}
