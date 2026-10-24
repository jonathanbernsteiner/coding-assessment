"use client";

import { useState } from "react";
import type { Board } from "../../../lib/admin/board.ts";
import { boardFilterOf, type FilterOption, type FilterSelection, filterColumns, filterGroupsOf } from "../../../lib/admin/board-filter.ts";
import type { CandidateDetails } from "../../../lib/admin/candidate-details.ts";
import type { ChallengeChoice } from "../../../lib/challenges/schema.ts";
import { ExtendDialog } from "../extend-dialog.tsx";
import { InviteDialog } from "../invite-dialog.tsx";
import { RemoveDialog } from "../remove-dialog.tsx";
import { BOARD_TEXT } from "../texts.ts";
import { FilterMenu } from "../ui/filter-menu.tsx";
import { SearchInput } from "../ui/search-input.tsx";
import { BoardColumn } from "./board-column.tsx";
import { CandidatePanel } from "./candidate-panel.tsx";
import { RoleChips, RoleHeader, type RoleHeaderView } from "./role-header.tsx";
import { type OpenDialog, useBoardActions } from "./use-board-actions.ts";

interface DialogsProps {
  readonly open: OpenDialog;
  readonly isMailReady: boolean;
  readonly challenges: readonly ChallengeChoice[];
  readonly close: () => void;
  readonly done: (message: string) => void;
}

function Dialogs({ open, isMailReady, challenges, close, done }: DialogsProps) {
  if (open === null) return null;
  if (open.kind === "invite") return <InviteDialog isMailReady={isMailReady} challenges={challenges} onClose={close} />;
  if (open.kind === "remove") return <RemoveDialog card={open.card} onDone={done} onClose={close} />;
  return open.card.extend === null ? null : <ExtendDialog card={open.card} extend={open.card.extend} isMailReady={isMailReady} onDone={done} onClose={close} />;
}

export interface RoleBoardProps {
  readonly role: RoleHeaderView;
  readonly rolesHref: string;
  readonly rolePath: string;
  readonly board: Board;
  readonly isMailReady: boolean;
  /** Completed's "View all". */
  readonly submissionsHref: string;
  /** What Invite offers, the default first. */
  readonly challenges: readonly ChallengeChoice[];
  readonly filterChallenges: readonly FilterOption[];
  /** The candidate whose details panel is open (?candidate=), with history and verdicts. */
  readonly details: CandidateDetails | null;
}

/** The role page: the topbar with Invite, the toolbar with search, Filter and the role's chips, the three columns with their card menus, and Candidate details. */
export function RoleBoard({ role, rolesHref, rolePath, board, isMailReady, submissionsHref, challenges, filterChallenges, details }: RoleBoardProps) {
  const [search, setSearch] = useState("");
  const [selection, setSelection] = useState<FilterSelection>({});
  const actions = useBoardActions(rolePath, isMailReady);
  const columns = filterColumns(board.columns, boardFilterOf(search, selection));

  return (
    <div className="dx-page role-board">
      <RoleHeader role={role} rolesHref={rolesHref} onInvite={() => actions.setOpen({ kind: "invite" })} />
      <div className="board-toolbar">
        <SearchInput label={BOARD_TEXT.search} placeholder={BOARD_TEXT.search} value={search} onSearch={setSearch} className="board-search" />
        <FilterMenu label={BOARD_TEXT.filter} groups={filterGroupsOf(board.columns, filterChallenges)} selection={selection} onChange={setSelection} />
        <RoleChips role={role} />
      </div>
      <div className="dx-body board-body">
        {isMailReady ? null : <p className="notice-line">{BOARD_TEXT.mailNotReady}. {BOARD_TEXT.mailNotReadyHint}</p>}
        {actions.notice === null ? null : <p className="board-notice" role="status">{actions.notice}</p>}
        <div className="board-columns">
          {columns.map((column) => (
            <BoardColumn key={column.stage} column={column} viewAllHref={column.stage === "completed" ? submissionsHref : null} staleCount={column.stage === "not_started" ? board.staleCount : 0} onChoose={actions.choose} />
          ))}
        </div>
      </div>
      {details === null ? null : <CandidatePanel details={details} closeHref={rolePath} onCopy={(link) => actions.copyLink(link, details.token)} />}
      <Dialogs open={actions.open} isMailReady={isMailReady} challenges={challenges} close={() => actions.setOpen(null)} done={actions.done} />
    </div>
  );
}
