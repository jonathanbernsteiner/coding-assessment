import { notFound } from "next/navigation";
import { PageTop } from "../../../../../components/admin/page-top.tsx";
import { RoleSettingsForm } from "../../../../../components/admin/roles/role-settings-form.tsx";
import { ROLE_TEXT } from "../../../../../components/admin/roles/texts.ts";
import { DASHBOARD_TEXT } from "../../../../../components/admin/texts.ts";
import { rolePath, ROLES_PATH, roleSettingsPath } from "../../../../../lib/challenges/roles.ts";
import { reviewerStores } from "../../../../../lib/server/review-page.ts";
import { requireReviewer } from "../../../../../lib/server/reviewer-session.ts";
import "../../../../../components/admin/roles/roles.css";

export const dynamic = "force-dynamic";

interface RoleSettingsPageProps {
  readonly params: Promise<{ roleId: string }>;
}

/** A role's Settings tab (`22-role-settings.jpg`): crumbs "Roles › <title> › Settings", the Details card with Save, the Visibility card. */
export default async function RoleSettingsPage({ params }: RoleSettingsPageProps) {
  const { roleId } = await params;
  await requireReviewer(roleSettingsPath(roleId));
  const role = await reviewerStores().roles.find(roleId);
  if (role === null) notFound();
  return (
    <div className="dx-page">
      <PageTop
        crumbs={[
          { label: DASHBOARD_TEXT.roles, href: ROLES_PATH },
          { label: role.title, href: rolePath(role.id) },
        ]}
        current={ROLE_TEXT.settings}
      />
      <div className="dx-body dx-body--text">
        <RoleSettingsForm role={role} />
      </div>
    </div>
  );
}
