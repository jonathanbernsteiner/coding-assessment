import { notFound } from "next/navigation";
import { RoleChips } from "../../../../../components/admin/board/role-header.tsx";
import { PageTop } from "../../../../../components/admin/page-top.tsx";
import { RoleSettingsForm } from "../../../../../components/admin/roles/role-settings-form.tsx";
import { ROLE_TEXT } from "../../../../../components/admin/roles/texts.ts";
import { DASHBOARD_TEXT } from "../../../../../components/admin/texts.ts";
import { rolePath, ROLES_PATH, roleSettingsPath, roleViewOf } from "../../../../../lib/challenges/roles.ts";
import { knownChoicesOf } from "../../../../../lib/roles/options.ts";
import { reviewerStores } from "../../../../../lib/server/review-page.ts";
import { requireReviewer } from "../../../../../lib/server/reviewer-session.ts";
import "../../../../../components/admin/roles/roles.css";
import "../../roles.css";

export const dynamic = "force-dynamic";

interface RoleSettingsPageProps {
  readonly params: Promise<{ roleId: string }>;
}

/** A role's Settings tab (`22-role-settings.jpg`): crumbs "Roles › <title> › Settings", the title with its chips as the h1, the Details card with Save, the Visibility card. */
export default async function RoleSettingsPage({ params }: RoleSettingsPageProps) {
  const { roleId } = await params;
  await requireReviewer(roleSettingsPath(roleId));
  const roles = await reviewerStores().roles.list();
  const role = roles.find((stored) => stored.id === roleId) ?? null;
  if (role === null) notFound();
  return (
    <div className="dx-page">
      <PageTop
        crumbs={[
          { label: DASHBOARD_TEXT.roles, href: ROLES_PATH },
          { label: role.title, href: rolePath(role.id) },
        ]}
        current={ROLE_TEXT.settings}
        isPageTitle={false}
      />
      <div className="dx-body dx-body--text">
        <header className="role-settings-head">
          <h1 className="dx-settings-title">{role.title}</h1>
          <RoleChips role={roleViewOf(role)} />
        </header>
        <RoleSettingsForm role={role} known={knownChoicesOf(roles)} />
      </div>
    </div>
  );
}
