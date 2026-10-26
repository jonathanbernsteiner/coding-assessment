"use client";

import { displayNameOf } from "../../lib/team/display-name.ts";
import { ROLE_LABELS, type TeamRole } from "../../lib/team/schema.ts";
import { Chip } from "../admin/ui/chip.tsx";
import { Menu, type MenuItem } from "../admin/ui/menu.tsx";
import type { TableColumn, TableRow } from "../admin/ui/table.tsx";
import { TWO_FACTOR_TEXT } from "./security-texts.ts";
import { TEAM_TEXT } from "./texts.ts";
import { Avatar } from "../admin/ui/avatar.tsx";

/** A member on the Team page as the page hands it over, the joined date already formatted on the server. */
export interface TeamRowData {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly role: TeamRole;
  readonly displayName: string | null;
  /** When they joined, "Oct 24, 2026". */
  readonly date: string;
  /** What the date column sorts by: the ISO time. */
  readonly sortDate: string;
  /** Two-factor is on: a small 2FA mark, and owners may reset it. */
  readonly hasTwoFactor: boolean;
  /** A machine account (the QA bot, flagged by pnpm team:qa-bot): "exempt: automation". Missing: no. */
  readonly isMachine?: boolean;
}

export type RowAction = "role" | "link" | "two-factor" | "remove";

export interface RowOptions {
  readonly canManage: boolean;
  readonly selfId: string | null;
  readonly onAction: (member: TeamRowData, action: RowAction) => void;
}

const ROLE_TONES: Readonly<Record<TeamRole, "accent" | "neutral">> = { owner: "accent", reviewer: "neutral" };
const ROW_ACTIONS: readonly RowAction[] = ["role", "link", "two-factor", "remove"];

export function teamColumns(canManage: boolean): readonly TableColumn[] {
  const columns: readonly TableColumn[] = [
    { id: "user", header: TEAM_TEXT.user, isSortable: true },
    { id: "joined", header: TEAM_TEXT.joined, isSortable: true },
    { id: "role", header: TEAM_TEXT.role, isSortable: true },
  ];
  return canManage ? [...columns, { id: "actions", header: "", align: "end" }] : columns;
}

/** A 24 px avatar with the display name, the full name with "You" on the signed-in member (and 2FA while it is on), the email under it. */
function UserCell({ member, isSelf }: { readonly member: TeamRowData; readonly isSelf: boolean }) {
  return (
    <span className="team-user">
      <Avatar initials={displayNameOf(member)} className="team-avatar" />
      <span className="team-person">
        <span className="team-name">
          {member.name}
          {isSelf ? <Chip tone="neutral">{TEAM_TEXT.you}</Chip> : null}
          {member.hasTwoFactor ? <span className="team-two-factor" title={TWO_FACTOR_TEXT.badgeTitle}>{TWO_FACTOR_TEXT.badge}</span> : null}
          {member.isMachine ? <Chip tone="neutral" title={TWO_FACTOR_TEXT.machineTitle}>{TWO_FACTOR_TEXT.machine}</Chip> : null}
        </span>
        <span className="ui-cell-sub">{member.email}</span>
      </span>
    </span>
  );
}

/**
 * Owners only. A member: Change role, Reset password, Reset two-factor (only while it is on),
 * Remove (red); nothing on one's own row (nobody changes themselves; one's own password and
 * two-factor are on Individual, behind the current password).
 */
function menuItems(member: TeamRowData, isSelf: boolean): readonly MenuItem[] {
  // Not on one's own row: a reset link needs no current password; Individual's Change password does.
  if (isSelf) return [];
  const reset: MenuItem = { id: "link", label: TEAM_TEXT.resetPassword };
  const twoFactor: readonly MenuItem[] = member.hasTwoFactor ? [{ id: "two-factor", label: TWO_FACTOR_TEXT.reset }] : [];
  return [{ id: "role", label: TEAM_TEXT.changeRole }, reset, ...twoFactor, { id: "remove", label: TEAM_TEXT.remove, tone: "danger" }];
}

const isRowAction = (id: string): id is RowAction => (ROW_ACTIONS as readonly string[]).includes(id);

export function teamRow(member: TeamRowData, options: RowOptions): TableRow {
  const isSelf = member.id === options.selfId;
  const pick = (id: string) => {
    if (isRowAction(id)) options.onAction(member, id);
  };
  return {
    id: member.id,
    cells: {
      user: <UserCell member={member} isSelf={isSelf} />,
      joined: member.date,
      role: <Chip tone={ROLE_TONES[member.role]}>{ROLE_LABELS[member.role]}</Chip>,
      actions: options.canManage && menuItems(member, isSelf).length > 0 ? <Menu label={TEAM_TEXT.actionsFor(member.name)} items={menuItems(member, isSelf)} onSelect={pick} /> : null,
    },
    sortValues: { user: member.name, joined: member.sortDate, role: member.role },
  };
}
