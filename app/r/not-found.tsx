import type { Metadata } from "next";
import { PageTop } from "../../components/admin/page-top.tsx";
import { ButtonLink } from "../../components/admin/ui/button.tsx";
import { EmptyState } from "../../components/admin/ui/empty-state.tsx";
import { ADMIN_NAV } from "../../lib/admin/nav.ts";
import { NOT_FOUND_TEXT as TEXT } from "../../components/admin/texts.ts";

export const metadata: Metadata = { title: TEXT.tab };

/** An unknown address under /r for someone logged in: inside the shell, with the way back, not the candidate's "use the link from your invitation email". */
export default function AdminNotFound() {
  const home = ADMIN_NAV[0]?.href ?? "/r";
  return (
    <div className="dx-page">
      <PageTop current={TEXT.title} />
      <EmptyState variant="centred" title={TEXT.title} text={TEXT.text} action={<ButtonLink variant="primary" href={home}>{TEXT.back}</ButtonLink>} />
    </div>
  );
}
