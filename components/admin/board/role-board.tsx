"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Board } from "../../../lib/admin/board.ts";
import { boardFilterOf, type FilterOption, type FilterSelection, filterColumns, filterGroupsOf } from "../../../lib/admin/board-filter.ts";
import { settingsPathOf } from "../../../lib/challenges/roles.ts";
import type { ChallengeChoice } from "../../../lib/challenges/schema.ts";
import { AwaitingInvite } from "../candidate-actions/awaiting-invite.tsx";
import { BulkUploadDialog } from "../candidate-actions/bulk-upload-dialog.tsx";
import { pendingCandidatesOf, RemindAllDialog, remindLeftOutOf } from "../candidate-actions/remind-all-dialog.tsx";
import { showToast } from "../candidate-actions/toast-bus.ts";
import { ToastHost } from "../candidate-actions/toast-host.tsx";
import type { ToastMessage } from "../candidate-actions/toast.tsx";
import { InviteDialog } from "../invite-dialog.tsx";
import { BOARD_TEXT } from "../texts.ts";
import { FilterMenu } from "../ui/filter-menu.tsx";
import { SearchInput } from "../ui/search-input.tsx";
import { BoardColumn } from "./board-column.tsx";
import { RoleHeader, type RoleHeaderView } from "./role-header.tsx";

/** The page's own dialogs: Invite, Bulk upload, Remind all. The cards carry their own menus and dialogs. */
type PageDialog = "invite" | "upload" | "remind" | null;

export interface RoleBoardProps {
  readonly role: RoleHeaderView;
  readonly rolesHref: string;
  /** The board's own path; its Settings tab (details, Mark as filled) sits under it. */
  readonly rolePath: string;
  readonly board: Board;
  readonly isMailReady: boolean;
  /** What Invite and Bulk upload offer: the role's live challenges (lib/challenges/invite-choices.ts), the default first. */
  readonly challenges: readonly ChallengeChoice[];
  readonly filterChallenges: readonly FilterOption[];
}

/**
 * The role page: the topbar with Invite, Bulk upload and Settings, the title with its chips and the line
 * saying what a role is for, the toolbar with search and Filter, the columns Not started, Review pending,
 * Reviewed and Expired, and the Awaiting invite list. Whether email goes out is said in the Invite dialog.
 */
export function RoleBoard({ role, rolesHref, rolePath, board, isMailReady, challenges, filterChallenges }: RoleBoardProps) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [selection, setSelection] = useState<FilterSelection>({});
  const [open, setOpen] = useState<PageDialog>(null);
  const columns = filterColumns(board.columns, boardFilterOf(search, selection));
  const pending = pendingCandidatesOf(board.columns.flatMap((column) => column.cards));
  const leftOut = remindLeftOutOf(board.columns.flatMap((column) => column.cards));
  const close = () => setOpen(null);
  const done = (message: ToastMessage) => {
    setOpen(null);
    showToast(message);
    router.refresh();
  };
  /** The upload dialog stays open on its result (what was added, what was skipped); Close closes it. */
  const uploaded = () => router.refresh();

  return (
    <div className="dx-page role-board">
      <RoleHeader role={role} rolesHref={rolesHref} settingsHref={settingsPathOf(rolePath)} onInvite={() => setOpen("invite")} onBulkUpload={() => setOpen("upload")} />
      <div className="board-toolbar">
        <SearchInput label={BOARD_TEXT.search} placeholder={BOARD_TEXT.search} value={search} onSearch={setSearch} className="board-search" />
        <FilterMenu label={BOARD_TEXT.filter} groups={filterGroupsOf(filterChallenges, board.columns.flatMap((column) => column.cards.map((card) => card.status)))} selection={selection} onChange={setSelection} />
      </div>
      <div className="dx-body board-body">
        <div className="board-columns">
          {columns.map((column) => (
            <BoardColumn
              key={column.status}
              column={column}
              viewAllHref={column.viewAllHref}
              onRemindAll={column.status === "not_started" && isMailReady && pending.length > 0 ? () => setOpen("remind") : null}
              remindCount={pending.length}
              remindHint={leftOut}
            />
          ))}
        </div>
        <AwaitingInvite cards={board.awaiting} />
      </div>
      {open === "invite" ? <InviteDialog isMailReady={isMailReady} challenges={challenges} scope="role" onClose={close} /> : null}
      {open === "upload" ? <BulkUploadDialog challenges={challenges} onUploaded={uploaded} onClose={close} /> : null}
      {open === "remind" ? <RemindAllDialog candidates={pending} leftOut={leftOut} onDone={done} onClose={close} /> : null}
      <ToastHost />
    </div>
  );
}
