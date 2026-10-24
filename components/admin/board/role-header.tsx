import { BOARD_TEXT } from "../texts.ts";
import { Button } from "../ui/button.tsx";
import { Chip } from "../ui/chip.tsx";
import { PageHeader } from "../ui/page-header.tsx";
import { MapPinIcon, UserPlusIcon } from "./board-icons.tsx";

export interface RoleHeaderView {
  readonly title: string;
  readonly location: string;
  readonly employmentType: string;
  readonly team: string;
}

/** "Software Engineer" with its location, type and team chips, and Invite. */
export function RoleHeader({ role, onInvite }: { readonly role: RoleHeaderView; readonly onInvite: () => void }) {
  const chips = (
    <span className="role-chips">
      <Chip>
        <MapPinIcon />
        {role.location}
      </Chip>
      <Chip>{role.employmentType}</Chip>
      <Chip>{role.team}</Chip>
    </span>
  );
  const invite = (
    <Button variant="primary" icon={<UserPlusIcon />} onClick={onInvite}>
      {BOARD_TEXT.invite}
    </Button>
  );
  return <PageHeader title={role.title} chips={chips} actions={invite} />;
}
