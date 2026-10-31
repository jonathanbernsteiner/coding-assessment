"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setChallengeArchivedAction } from "../../../app/r/assessments/actions.ts";
import { type ChallengeCard as Card, starterDownloadPath } from "../../../lib/challenges/catalog.ts";
import { DownloadIcon } from "../board/board-icons.tsx";
import { showToast } from "../candidate-actions/toast-bus.ts";
import { Menu, type MenuItem } from "../ui/menu.tsx";
import { ArchiveDialog } from "./archive-dialog.tsx";
import { CopyDialog } from "./copy-dialog.tsx";
import { ArchiveIcon, ArchiveRestoreIcon, CopyToIcon, PencilIcon } from "./icons.tsx";
import { RenameDialog } from "./rename-dialog.tsx";
import { CHALLENGE_TEXT } from "./texts.ts";

const TEXT = CHALLENGE_TEXT.list;

type Open = "rename" | "copy" | "archive" | null;

interface ChallengeActionsProps {
  readonly card: Card;
  /** Every role's title: Copy to role offers the others. */
  readonly roles: readonly string[];
  /** An Unarchive that failed (the archive dialog shows its own errors). */
  readonly onError?: (message: string) => void;
}

function itemsOf(card: Card): readonly MenuItem[] {
  return [
    { id: "rename", label: TEXT.rename, icon: <PencilIcon /> },
    { id: "copy", label: CHALLENGE_TEXT.copy.menu, icon: <CopyToIcon /> },
    { id: "download", label: TEXT.download, icon: <DownloadIcon /> },
    card.isArchived ? { id: "unarchive", label: TEXT.unarchive, icon: <ArchiveRestoreIcon /> } : { id: "archive", label: TEXT.archive, icon: <ArchiveIcon /> },
  ];
}

/**
 * An assessment's "…" menu, the same on its card and in its page's topbar:
 * Rename, Copy to role…, Download zip and Archive (Unarchive), with their dialogs and toasts.
 */
export function ChallengeActions({ card, roles, onError }: ChallengeActionsProps) {
  const router = useRouter();
  const [open, setOpen] = useState<Open>(null);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [isPending, startChange] = useTransition();
  const done = () => router.refresh();

  const setArchived = (isArchived: boolean) =>
    startChange(async () => {
      setArchiveError(null);
      const result = await setChallengeArchivedAction(card.id, card.version, isArchived);
      if (!result.ok) return isArchived ? setArchiveError(result.message) : onError?.(result.message);
      setOpen(null);
      showToast({ title: isArchived ? TEXT.toastArchived : TEXT.toastUnarchived, detail: card.title });
      done();
    });
  const pick = (id: string) => {
    if (id === "rename") return setOpen("rename");
    if (id === "copy") return setOpen("copy");
    if (id === "download") return window.location.assign(starterDownloadPath(card.id));
    if (id === "archive") return setOpen("archive");
    setArchived(false);
  };

  return (
    <>
      <Menu label={TEXT.menuLabel(card.title)} items={itemsOf(card)} onSelect={pick} />
      {open === "rename" ? (
        <RenameDialog
          id={card.id}
          version={card.version}
          title={card.title}
          onClose={() => setOpen(null)}
          onRenamed={() => {
            setOpen(null);
            showToast({ title: TEXT.toastRenamed });
            done();
          }}
        />
      ) : null}
      {open === "copy" ? <CopyDialog id={card.id} title={card.title} roles={roles.filter((role) => role !== card.role)} onClose={() => setOpen(null)} /> : null}
      {open === "archive" ? <ArchiveDialog title={card.title} isPending={isPending} error={archiveError} onConfirm={() => setArchived(true)} onClose={() => setOpen(null)} /> : null}
    </>
  );
}
