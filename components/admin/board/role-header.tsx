import type { Crumb } from "../page-top.tsx";
import { PageTop } from "../page-top.tsx";
import { UploadIcon } from "../candidate-actions/icons.tsx";
import { ROLE_MESSAGES } from "../../../lib/roles/texts.ts";
import { BOARD_TEXT } from "../texts.ts";
import { Button } from "../ui/button.tsx";
import { Chip } from "../ui/chip.tsx";
import { MapPinIcon, UserPlusIcon } from "./board-icons.tsx";

export interface RoleHeaderView {
  readonly title: string;
  readonly location: string;
  readonly employmentType: string;
  readonly team: string;
  readonly isOpen: boolean;
}

interface RoleHeaderProps {
  readonly role: RoleHeaderView;
  readonly rolesHref: string;
  readonly onInvite: () => void;
  readonly onBulkUpload: () => void;
}

/** The topbar of a role's page: crumbs "Roles › <role>", Invite (primary) and Bulk upload at the right (ref 11); both off, with the reason as their title, while the role is filled. */
export function RoleHeader({ role, rolesHref, onInvite, onBulkUpload }: RoleHeaderProps) {
  const crumbs: readonly Crumb[] = [{ label: BOARD_TEXT.roles, href: rolesHref }];
  const closedTitle = role.isOpen ? undefined : ROLE_MESSAGES.closed;
  const actions = (
    <>
      <Button variant="primary" size="sm" icon={<UserPlusIcon />} onClick={onInvite} disabled={!role.isOpen} title={closedTitle}>
        {BOARD_TEXT.invite}
      </Button>
      <Button size="sm" icon={<UploadIcon />} onClick={onBulkUpload} disabled={!role.isOpen} title={closedTitle}>
        {BOARD_TEXT.bulkUpload}
      </Button>
    </>
  );
  return <PageTop crumbs={crumbs} current={role.title} actions={actions} />;
}

/** The role's facts as chips: location with a pin, employment type, team. */
export function RoleChips({ role }: { readonly role: RoleHeaderView }) {
  return (
    <span className="role-chips">
      <Chip icon={<MapPinIcon />}>{role.location}</Chip>
      <Chip>{role.employmentType}</Chip>
      <Chip>{role.team}</Chip>
    </span>
  );
}
