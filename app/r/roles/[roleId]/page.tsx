import type { Metadata } from "next";
import { recordTitle } from "../../../../lib/server/record-title.ts";
import { DASHBOARD_TEXT } from "../../../../components/admin/texts.ts";
import { notFound } from "next/navigation";
import { RoleBoard } from "../../../../components/admin/board/role-board.tsx";
import { roleChallengeOptions } from "../../../../lib/admin/role-board.ts";
import { inviteChoicesOf } from "../../../../lib/challenges/invite-choices.ts";
import { challengesOfRole, rolePath, ROLES_PATH, roleViewOf } from "../../../../lib/challenges/roles.ts";
import { reviewerStores } from "../../../../lib/server/review-page.ts";
import { requireReviewer } from "../../../../lib/server/reviewer-session.ts";
import { rolePageData } from "../../../../lib/server/role-page.ts";
import "../roles.css";

export const dynamic = "force-dynamic";

/** "<role> · Roles · Coding Assessment" in the browser tab. */
export async function generateMetadata({ params }: RolePageProps): Promise<Metadata> {
  const { roleId } = await params;
  return recordTitle(DASHBOARD_TEXT.roles, async () => (await reviewerStores().roles.find(roleId))?.title ?? null);
}

interface RolePageProps {
  readonly params: Promise<{ roleId: string }>;
}

/** One role: its candidates by stage, search and Filter, Invite and Bulk upload (its live challenges), the card menus with their dialogs, and Awaiting invite. */
export default async function RolePage({ params }: RolePageProps) {
  const { roleId } = await params;
  await requireReviewer(rolePath(roleId));
  const stores = reviewerStores();
  const stored = await stores.roles.find(roleId);
  if (stored === null) notFound();
  const role = roleViewOf(stored);
  const path = rolePath(role.id);
  const [{ board, isMailReady }, challenges] = await Promise.all([rolePageData(role), stores.challenges.list()]);
  return (
    <RoleBoard
      role={role}
      rolesHref={ROLES_PATH}
      rolePath={path}
      board={board}
      isMailReady={isMailReady}
      challenges={inviteChoicesOf(challengesOfRole(role, challenges), [stored])}
      filterChallenges={roleChallengeOptions(role, challenges)}
    />
  );
}
