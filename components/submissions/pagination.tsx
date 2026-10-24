import { type SubmissionsQuery, submissionsHref } from "../../lib/submissions/params.ts";
import type { SubmissionsPage } from "../../lib/submissions/query.ts";
import { ButtonLink, buttonClass } from "../admin/ui/button.tsx";
import { SUBMISSIONS_TEXT as TEXT } from "./texts.ts";

interface PageLinkProps {
  readonly href: string | null;
  readonly rel: "prev" | "next";
  readonly label: string;
}

/** A small button link, or the same button greyed out at either end. */
function PageLink({ href, rel, label }: PageLinkProps) {
  if (href === null) {
    return (
      <span className={buttonClass({ size: "sm" })} aria-disabled="true">
        {label}
      </span>
    );
  }
  return (
    <ButtonLink href={href} size="sm" rel={rel}>
      {label}
    </ButtonLink>
  );
}

interface PaginationProps {
  readonly query: SubmissionsQuery;
  readonly result: SubmissionsPage;
}

/** "51–100 of 123" with Previous and Next; only when the rows take more than one page. */
export function Pagination({ query, result }: PaginationProps) {
  if (result.pageCount <= 1) return null;
  const hrefOf = (page: number) => submissionsHref({ ...query, page });
  return (
    <nav className="submissions-pagination" aria-label={TEXT.pages}>
      <span className="submissions-range">{TEXT.range(result.from, result.to, result.total)}</span>
      <div className="submissions-pages">
        <PageLink href={result.page === 1 ? null : hrefOf(result.page - 1)} rel="prev" label={TEXT.previous} />
        <PageLink href={result.page === result.pageCount ? null : hrefOf(result.page + 1)} rel="next" label={TEXT.next} />
      </div>
    </nav>
  );
}
