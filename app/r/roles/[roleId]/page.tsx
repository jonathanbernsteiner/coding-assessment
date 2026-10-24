import { notFound } from "next/navigation";
import { RoleBoard } from "../../../../components/admin/board/role-board.tsx";
import { roleChallengeOptions } from "../../../../lib/admin/role-board.ts";
import { choicesOf } from "../../../../lib/challenges/registry.ts";
import { findRole, rolePath, ROLES_PATH } from "../../../../lib/challenges/roles.ts";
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
  const role = findRole((await params).roleId);
  if (role === null) notFound();
  const path = rolePath(role.id);
  await requireReviewer(path);
  const [{ board, isMailReady }, challenges] = await Promise.all([rolePageData(role), reviewerStores().challenges.list()]);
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
