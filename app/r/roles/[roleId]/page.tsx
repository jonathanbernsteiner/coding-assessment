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
  readonly searchParams: Promise<{ candidate?: string | string[] }>;
}

/** One role: its candidates by stage, search and Filter, Invite, the card menus and Candidate details (?candidate=). */
export default async function RolePage({ params, searchParams }: RolePageProps) {
  const role = findRole((await params).roleId);
  if (role === null) notFound();
  const path = rolePath(role.id);
  await requireReviewer(path);
  const [{ board, details, isMailReady }, challenges] = await Promise.all([rolePageData(role, (await searchParams).candidate), reviewerStores().challenges.list()]);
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
      details={details}
    />
  );
}
