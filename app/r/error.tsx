"use client";

import { PageTop } from "../../components/admin/page-top.tsx";
import { ERROR_TEXT as TEXT } from "../../components/admin/texts.ts";
import { Button, ButtonLink } from "../../components/admin/ui/button.tsx";
import { EmptyState } from "../../components/admin/ui/empty-state.tsx";
import { ADMIN_NAV } from "../../lib/admin/nav.ts";

interface AdminErrorProps {
  /** Re-fetches and re-renders the segment (Next.js 16.3+). */
  readonly retry: () => void;
}

/**
 * A company page that threw while loading: the shell stays, the page says so with Try again and the way to the
 * dashboard, instead of the framework's bare white error page. The server log has the cause.
 */
export default function AdminError({ retry }: AdminErrorProps) {
  const home = ADMIN_NAV[0]?.href ?? "/r";
  return (
    <div className="dx-page">
      <PageTop current={TEXT.title} />
      <EmptyState
        variant="centred"
        title={TEXT.title}
        text={TEXT.text}
        action={
          <span className="admin-error-actions">
            <Button variant="primary" onClick={retry}>{TEXT.retry}</Button>
            <ButtonLink variant="ghost" href={home}>{TEXT.back}</ButtonLink>
          </span>
        }
      />
    </div>
  );
}
