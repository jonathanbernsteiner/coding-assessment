import type { Metadata } from "next";
import { recordTitle } from "../../../../../lib/server/record-title.ts";
import { notFound } from "next/navigation";
import { PageTop } from "../../../../../components/admin/page-top.tsx";
import { ROLE_SAVE_INITIAL, RoleSettingsForm } from "../../../../../components/admin/roles/role-settings-form.tsx";
import { TopbarSave, TopbarSaveProvider } from "../../../../../components/admin/topbar-save.tsx";
import { ROLE_TEXT } from "../../../../../components/admin/roles/texts.ts";
import { DASHBOARD_TEXT } from "../../../../../components/admin/texts.ts";
import { challengesOfRole, rolePath, ROLES_PATH, roleSettingsPath } from "../../../../../lib/challenges/roles.ts";
import { knownChoicesOf } from "../../../../../lib/roles/options.ts";
import { reviewerStores } from "../../../../../lib/server/review-page.ts";
import { requireReviewer } from "../../../../../lib/server/reviewer-session.ts";
import "../../../../../components/admin/roles/roles.css";
import "../../roles.css";

export const dynamic = "force-dynamic";

/** "Settings · <role> · Roles · Coding Assessment" in the browser tab. */
export async function generateMetadata({ params }: RoleSettingsPageProps): Promise<Metadata> {
  const { roleId } = await params;
  return recordTitle(DASHBOARD_TEXT.roles, async () => (await reviewerStores().roles.find(roleId))?.title ?? null, ROLE_TEXT.settings);
}

interface RoleSettingsPageProps {
  readonly params: Promise<{ roleId: string }>;
}

/** A role's Settings tab (`22-role-settings.jpg`): crumbs "Roles › <title> › Settings" with the Details card's Save at the right, the title as the h1, the Details card, the Visibility card, as wide as the topbar. */
export default async function RoleSettingsPage({ params }: RoleSettingsPageProps) {
  const { roleId } = await params;
  await requireReviewer(roleSettingsPath(roleId));
  const stores = reviewerStores();
  const [roles, challenges] = await Promise.all([stores.roles.list(), stores.challenges.list()]);
  const role = roles.find((stored) => stored.id === roleId) ?? null;
  if (role === null) notFound();
  return (
    <TopbarSaveProvider initial={ROLE_SAVE_INITIAL}>
      <div className="dx-page">
        <PageTop
          crumbs={[
            { label: DASHBOARD_TEXT.roles, href: ROLES_PATH },
            { label: role.title, href: rolePath(role.id) },
          ]}
          current={ROLE_TEXT.settings}
          isPageTitle={false}
          actions={<TopbarSave />}
        />
        <div className="dx-body dx-body--text role-settings-page">
          <header className="role-settings-head">
            <h1 className="dx-settings-title">{role.title}</h1>
          </header>
          <RoleSettingsForm role={role} known={knownChoicesOf(roles)} canDelete={roles.length > 1 && challengesOfRole(role, challenges).length === 0} />
        </div>
      </div>
    </TopbarSaveProvider>
  );
}
