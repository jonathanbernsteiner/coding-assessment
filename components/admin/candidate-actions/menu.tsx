"use client";

import type { CandidateCard } from "../../../lib/admin/board.ts";
import { isMenuChoice, menuItemsOf } from "../../../lib/admin/card-menu.ts";
import { ExtendDialog } from "../extend-dialog.tsx";
import { ConfirmDialog } from "../ui/confirm-dialog.tsx";
import { BOARD_TEXT } from "../texts.ts";
import { Menu, type MenuPlacement } from "../ui/menu.tsx";
import { DetailsDialog } from "./details-dialog.tsx";
import { ForceDeleteDialog } from "./force-delete-dialog.tsx";
import { MENU_ICONS } from "./icons.tsx";
import { ReopenDialog } from "./reopen-dialog.tsx";
import { ToastHost } from "./toast-host.tsx";
import { type DialogKind, useCandidateActions } from "./use-candidate-actions.ts";
import { WithdrawDialog } from "./withdraw-dialog.tsx";
import "./candidate-actions.css";
import { removeAction } from "../../../app/r/invites/actions.ts";

interface CandidateActionsMenuProps {
  /** The candidate as the board builds it (lib/admin/board.ts candidateCardOf): status, offers and dialog facts. */
  readonly candidate: CandidateCard;
  readonly placement?: MenuPlacement;
}

interface DialogsProps {
  readonly open: DialogKind | null;
  readonly card: CandidateCard;
  readonly close: () => void;
  readonly done: ReturnType<typeof useCandidateActions>["done"];
}

function Dialogs({ open, card, close, done }: DialogsProps) {
  switch (open) {
    case "details":
      return <DetailsDialog card={card} onDone={done} onClose={close} />;
    case "reopen":
      return <ReopenDialog card={card} kind="re_record" onDone={done} onClose={close} />;
    case "missing_video":
      return <ReopenDialog card={card} kind="missing_video" onDone={done} onClose={close} />;
    case "withdraw":
      return <WithdrawDialog card={card} onDone={done} onClose={close} />;
    case "force_delete":
      return <ForceDeleteDialog card={card} onDone={done} onClose={close} />;
    case "extend":
      return card.extend === null ? null : <ExtendDialog card={card} extend={card.extend} isMailReady={card.canEmail} onDone={(message) => done({ title: message })} onClose={close} />;
    case "remove":
      return <ConfirmDialog title={BOARD_TEXT.removeTitle(card.name)} text={BOARD_TEXT.removeText} action={BOARD_TEXT.removeButton} run={() => removeAction(card.token)} onDone={(message) => done({ title: message })} onClose={close} />;
    default:
      return null;
  }
}

interface CandidateActionsViewProps extends CandidateActionsMenuProps {
  /** The menu's state from useCandidateActions, held by a parent that opens dialogs too (the board card opens Candidate details on a click). */
  readonly actions: ReturnType<typeof useCandidateActions>;
}

/** The "⋯" menu with its dialogs and toast, driven by state the parent holds. Clicks inside never reach the card or row around it. */
export function CandidateActionsView({ candidate, actions, placement = "bottom-end" }: CandidateActionsViewProps) {
  const items = menuItemsOf(candidate).map((item) => ({ ...item, icon: MENU_ICONS[item.id]() }));
  return (
    <span className="candidate-actions" onClick={(event) => event.stopPropagation()}>
      <Menu label={BOARD_TEXT.menu(candidate.name)} items={items} placement={placement} onSelect={(id) => (isMenuChoice(id) ? actions.choose(id) : undefined)} />
      <Dialogs open={actions.open} card={candidate} close={actions.close} done={actions.done} />
      <ToastHost />
    </span>
  );
}

/**
 * The "⋯" menu of one candidate, with its dialogs and toast: the same on a board card, a Submissions
 * row and a challenge's Submissions tab. Only the items that apply (lib/admin/card-menu.ts).
 */
export function CandidateActionsMenu({ candidate, placement = "bottom-end" }: CandidateActionsMenuProps) {
  const actions = useCandidateActions(candidate);
  return <CandidateActionsView candidate={candidate} actions={actions} placement={placement} />;
}
