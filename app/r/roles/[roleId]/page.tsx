import { notFound } from "next/navigation";
import { RoleBoard } from "../../../../components/admin/board/role-board.tsx";
import { roleChallengeOptions } from "../../../../lib/admin/role-board.ts";
import { choicesOf } from "../../../../lib/challenges/registry.ts";
import { rolePath, ROLES_PATH, roleViewOf } from "../../../../lib/challenges/roles.ts";
import { reviewerStores } from "../../../../lib/server/review-page.ts";
import { requireReviewer } from "../../../../lib/server/reviewer-session.ts";
import { rolePageData } from "../../../../lib/server/role-page.ts";
import { SUBMISSIONS_PATH } from "../../../../lib/submissions/params.ts";
import "../roles.css";

export const dynamic = "force-dynamic";

interface RolePageProps {
  readonly params: Promise<{ roleId: string }>;
}

/** One role: its candidates by stage, search and Filter, Invite, Bulk upload, the card menus with their dialogs, and Awaiting invite. */
export default async function RolePage({ params }: RolePageProps) {
  const { roleId } = await params;
  await requireReviewer(rolePath(roleId));
  const stores = reviewerStores();
  const stored = await stores.roles.find(roleId);
  if (stored === null) notFound();
  const role = roleViewOf(stored);
  const path = rolePath(role.id);
  const [{ board, isMailReady }, challenges] = await Promise.all([rolePageData(role), stores.challenges.list()]);
  const challengeIds = new Set(roleChallengeOptions(role, challenges).map((option) => option.value));
  return (
    <RoleBoard
      role={role}
      rolesHref={ROLES_PATH}
      rolePath={path}
      board={board}
      isMailReady={isMailReady}
      submissionsHref={SUBMISSIONS_PATH}
      challenges={choicesOf(challenges).filter((choice) => challengeIds.has(choice.id))}
      filterChallenges={roleChallengeOptions(role, challenges)}
    />
  );
}
