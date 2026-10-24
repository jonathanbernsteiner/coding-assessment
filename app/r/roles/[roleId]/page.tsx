import { notFound } from "next/navigation";
import { RoleBoard } from "../../../../components/admin/board/role-board.tsx";
import { roleChallengeOptions } from "../../../../lib/admin/role-board.ts";
import { ADMIN_NAV } from "../../../../lib/admin/nav.ts";
import { challengeChoices } from "../../../../lib/challenges/registry.ts";
import { findRole, rolePath } from "../../../../lib/challenges/roles.ts";
import { REVIEWER_HOME } from "../../../../lib/server/reviewer-auth.ts";
import { requireReviewer } from "../../../../lib/server/reviewer-session.ts";
import { rolePageData } from "../../../../lib/server/role-page.ts";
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
  const { board, details, isMailReady } = await rolePageData(role, (await searchParams).candidate);
  const challengeIds = new Set(roleChallengeOptions(role).map((option) => option.value));
  return (
    <RoleBoard
      role={role}
      rolePath={path}
      board={board}
      isMailReady={isMailReady}
      submissionsHref={ADMIN_NAV.find((item) => item.id === "submissions")?.href ?? REVIEWER_HOME}
      challenges={challengeChoices().filter((choice) => challengeIds.has(choice.id))}
      filterChallenges={roleChallengeOptions(role)}
      details={details}
    />
  );
}
