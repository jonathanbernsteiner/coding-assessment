import type { Metadata } from "next";
import Link from "next/link";
import { MapPinIcon } from "../../../components/admin/board/board-icons.tsx";
import { ToastHost } from "../../../components/admin/candidate-actions/toast-host.tsx";
import { PageTop } from "../../../components/admin/page-top.tsx";
import { NewRoleButton } from "../../../components/admin/roles/new-role-button.tsx";
import { RoleRowMenu } from "../../../components/admin/roles/role-row-menu.tsx";
import { ROLE_TEXT } from "../../../components/admin/roles/texts.ts";
import { DASHBOARD_TEXT, ROLES_TEXT } from "../../../components/admin/texts.ts";
import { Chip } from "../../../components/admin/ui/chip.tsx";
import { Table, type TableRow } from "../../../components/admin/ui/table.tsx";
import { listedInvites } from "../../../lib/admin/find.ts";
import { invitesOfRole } from "../../../lib/admin/role-board.ts";
import { challengesOfRole, type Role, rolePath, ROLES_PATH } from "../../../lib/challenges/roles.ts";
import type { Challenge } from "../../../lib/challenges/schema.ts";
import type { Invite } from "../../../lib/invite/schema.ts";
import { employmentTypeLabel, knownChoicesOf } from "../../../lib/roles/options.ts";
import { adminContext } from "../../../lib/server/admin-context.ts";
import { reviewerStores } from "../../../lib/server/review-page.ts";
import { requireReviewer } from "../../../lib/server/reviewer-session.ts";
import "../../../components/admin/roles/roles.css";
import "./roles.css";

export const dynamic = "force-dynamic";

/** "Roles · Coding Assessment" in the browser tab. */
export const metadata: Metadata = { title: DASHBOARD_TEXT.roles };

/** Team and Type go on a narrow window, so Candidates and the row menu stay in view without scrolling sideways. */
const NARROW_HIDDEN = "roles-narrow-hidden";

const COLUMNS = [
  { id: "title", header: ROLES_TEXT.role, isSortable: true },
  { id: "status", header: ROLES_TEXT.status, isSortable: true },
  { id: "team", header: ROLES_TEXT.team, className: NARROW_HIDDEN },
  { id: "type", header: ROLES_TEXT.type, className: NARROW_HIDDEN },
  { id: "location", header: ROLES_TEXT.location },
  { id: "challenges", header: ROLES_TEXT.challenges, align: "end" },
  { id: "candidates", header: ROLES_TEXT.candidates, isSortable: true, align: "end" },
  { id: "actions", header: "", align: "end" },
] as const;

function rowOf(role: Role, invites: readonly Invite[], challenges: readonly Challenge[], isLastRole: boolean): TableRow {
  const candidates = invitesOfRole(invites, role, challenges).length;
  return {
    id: role.id,
    cells: {
      title: (
        <span className="role-title-cell">
          <Link href={rolePath(role.id)}>{role.title}</Link>
        </span>
      ),
      status: role.isOpen ? <Chip tone="good">{ROLE_TEXT.open}</Chip> : <Chip>{ROLE_TEXT.filled}</Chip>,
      team: role.team,
      type: employmentTypeLabel(role.employmentType),
      location: (
        <span className="role-chips">
          {role.locations.map((place) => (
            <Chip key={place} icon={<MapPinIcon />}>{place}</Chip>
          ))}
        </span>
      ),
      challenges: challengesOfRole(role, challenges).length,
      candidates,
      actions: <RoleRowMenu role={{ id: role.id, title: role.title, version: role.version, isOpen: role.isOpen, canDelete: !isLastRole && challengesOfRole(role, challenges).length === 0 }} />,
    },
    // Open sorts before Filled, ascending.
    sortValues: { title: role.title, status: role.isOpen ? 0 : 1, candidates },
  };
}

/** Every role as a table row: its status, team, type, location, how many assessments and candidates it has; the title opens its board, the row menu its Settings tab. */
export default async function RolesPage() {
  await requireReviewer(ROLES_PATH);
  const stores = reviewerStores();
  const [invites, challenges, roles] = await Promise.all([listedInvites(adminContext().deps.invites), stores.challenges.list(), stores.roles.list()]);
  return (
    <div className="dx-page">
      <PageTop current={DASHBOARD_TEXT.roles} actions={<NewRoleButton known={knownChoicesOf(roles)} />} />
      <div className="dx-body dx-body--flush roles-page">
        <Table label={DASHBOARD_TEXT.roles} columns={COLUMNS} rows={roles.map((role) => rowOf(role, invites, challenges, roles.length === 1))} initialSort={{ columnId: "title", direction: "ascending" }} />
      </div>
      <ToastHost />
    </div>
  );
}
