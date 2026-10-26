import type { Crumb } from "../page-top.tsx";
import { PageTop } from "../page-top.tsx";
import { UploadIcon } from "../challenges/icons.tsx";
import { ROLE_MESSAGES } from "../../../lib/roles/texts.ts";
import { BOARD_TEXT } from "../texts.ts";
import { ROLE_TEXT } from "../roles/texts.ts";
import { Button, ButtonLink } from "../ui/button.tsx";
import { Chip } from "../ui/chip.tsx";
import { SettingsIcon } from "../ui/icons.tsx";
import { ClockIcon, MapPinIcon, UserPlusIcon, UsersIcon } from "./board-icons.tsx";

export interface RoleHeaderView {
  readonly title: string;
  /** Every place the role can be done from; one chip each. */
  readonly locations: readonly string[];
  readonly employmentType: string;
  readonly team: string;
  /** A filled role takes no invites until it is reopened. */
  readonly isOpen: boolean;
}

interface RoleHeaderProps {
  readonly role: RoleHeaderView;
  readonly rolesHref: string;
  /** The role's Settings tab, behind the gear at the right. */
  readonly settingsHref: string;
  readonly onInvite: () => void;
  readonly onBulkUpload: () => void;
}

/**
 * The top of a role's page: the topbar with crumbs "Roles › <role>", Invite (primary), Bulk upload and
 * the Settings gear (Invite and Bulk upload off, with the reason as their title, while the role
 * is filled); under it the title as the page's h1 with its chips beside it, the way the role's Settings
 * tab heads its page.
 */
export function RoleHeader({ role, rolesHref, settingsHref, onInvite, onBulkUpload }: RoleHeaderProps) {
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
      <ButtonLink href={settingsHref} variant="ghost" size="sm" icon={<SettingsIcon />} aria-label={ROLE_TEXT.settingsLabel} title={ROLE_TEXT.settingsLabel} />
    </>
  );
  return (
    <>
      <PageTop crumbs={crumbs} current={role.title} isPageTitle={false} actions={actions} />
      <header className="role-board-head">
        <div className="role-board-title">
          <h1>{role.title}</h1>
          <RoleChips role={role} />
        </div>
      </header>
    </>
  );
}

/** The role's facts as chips, each with its glyph and its label on hover: every location with a pin, the employment type with a clock, the team with people. */
function RoleChips({ role }: { readonly role: RoleHeaderView }) {
  return (
    <span className="role-chips">
      {role.locations.map((place) => (
        <Chip key={place} icon={<MapPinIcon />} title={ROLE_TEXT.location}>{place}</Chip>
      ))}
      <Chip icon={<ClockIcon />} title={ROLE_TEXT.employmentType}>{role.employmentType}</Chip>
      <Chip icon={<UsersIcon />} title={ROLE_TEXT.team}>{role.team}</Chip>
    </span>
  );
}
