"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteRoleAction, markFilledAction, reopenRoleAction } from "../../../app/r/roles/actions.ts";
import { roleSettingsPath } from "../../../lib/challenges/roles.ts";
import type { Role } from "../../../lib/roles/schema.ts";
import { TrashIcon } from "../challenges/icons.tsx";
import { showToast } from "../candidate-actions/toast-bus.ts";
import { Button } from "../ui/button.tsx";
import { Dialog, DialogFooter } from "../ui/dialog.tsx";
import { SettingsIcon } from "../ui/icons.tsx";
import { Menu, type MenuItem } from "../ui/menu.tsx";
import { CircleCheckIcon } from "../ui/icons.tsx";
import { RotateIcon } from "./role-icons.tsx";
import { ROLE_TEXT } from "./texts.ts";

export type RoleRowView = Pick<Role, "id" | "title" | "version" | "isOpen"> & {
  /** Delete role is offered only while no assessment names the role (and it is not the last one). */
  readonly canDelete: boolean;
};

function itemsOf(role: RoleRowView): readonly MenuItem[] {
  return [
    { id: "edit", label: ROLE_TEXT.editRole, icon: <SettingsIcon />, href: roleSettingsPath(role.id) },
    role.isOpen ? { id: "fill", label: ROLE_TEXT.markFilled, icon: <CircleCheckIcon /> } : { id: "reopen", label: ROLE_TEXT.reopen, icon: <RotateIcon /> },
    ...(role.canDelete ? [{ id: "delete", label: ROLE_TEXT.deleteRole, icon: <TrashIcon />, tone: "danger" as const }] : []),
  ];
}

/** The row's "…" menu on the roles list: Edit role (the Settings tab), Mark as filled or Reopen role, and Delete role for a role without assessments (asks first). Each says what it did in a toast. */
export function RoleRowMenu({ role }: { readonly role: RoleRowView }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isDeleting, setDeleting] = useState(false);
  const [isPending, startAction] = useTransition();
  const fillOrReopen = (id: "fill" | "reopen") =>
    startAction(async () => {
      const result = await (id === "fill" ? markFilledAction(role.id, role.version) : reopenRoleAction(role.id, role.version));
      if (!result.ok) return setError(result.message);
      setError(null);
      showToast(id === "fill" ? { title: ROLE_TEXT.toastFilled, detail: role.title } : { title: ROLE_TEXT.toastReopened, detail: role.title });
      router.refresh();
    });
  const remove = () =>
    startAction(async () => {
      const result = await deleteRoleAction(role.id, role.version);
      if (!result.ok) return setError(result.message);
      setDeleting(false);
      setError(null);
      showToast({ title: ROLE_TEXT.toastDeleted, detail: role.title });
      router.refresh();
    });
  const select = (id: string) => {
    if (id === "fill" || id === "reopen") fillOrReopen(id);
    if (id === "delete") setDeleting(true);
  };
  return (
    <span className="role-row-actions">
      {error === null || isDeleting ? null : <span className="ui-field-error" role="alert">{error}</span>}
      <Menu label={ROLE_TEXT.menu(role.title)} items={itemsOf(role)} onSelect={select} />
      {isDeleting ? (
        <Dialog title={ROLE_TEXT.deleteTitle(role.title)} description={ROLE_TEXT.deleteDescription} size="sm" onClose={() => setDeleting(false)}>
          {error === null ? null : <p className="error" role="alert">{error}</p>}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleting(false)}>{ROLE_TEXT.cancel}</Button>
            <Button variant="danger" isBusy={isPending} onClick={remove}>{ROLE_TEXT.deleteConfirm}</Button>
          </DialogFooter>
        </Dialog>
      ) : null}
    </span>
  );
}
