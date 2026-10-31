"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteRoleAction } from "../../../app/r/roles/actions.ts";
import { ROLES_PATH } from "../../../lib/challenges/roles.ts";
import type { Role } from "../../../lib/roles/schema.ts";
import { TrashIcon } from "../challenges/icons.tsx";
import { showToast } from "../candidate-actions/toast-bus.ts";
import { Button } from "../ui/button.tsx";
import { Card } from "../ui/card.tsx";
import { Dialog, DialogFooter } from "../ui/dialog.tsx";
import { ROLE_TEXT } from "./texts.ts";

interface DeleteRoleCardProps {
  readonly role: Pick<Role, "id" | "title" | "version">;
  /** Only a role no assessment names, and never the last one (lib/roles/service.ts). */
  readonly canDelete: boolean;
}

/**
 * The danger zone at the bottom of a role's Settings: what deleting does and the red
 * "Delete role" that asks first, or, while the role has assessments, the reason as plain text. "Delete role"
 * is said once, on the button.
 */
export function DeleteRoleCard({ role, canDelete }: DeleteRoleCardProps) {
  const router = useRouter();
  const [isAsking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startDelete] = useTransition();
  const remove = () =>
    startDelete(async () => {
      setError(null);
      const result = await deleteRoleAction(role.id, role.version);
      if (!result.ok) return setError(result.message);
      showToast({ title: ROLE_TEXT.toastDeleted, detail: role.title });
      router.push(ROLES_PATH);
    });
  return (
    <>
      <Card padding="none" label={ROLE_TEXT.dangerZone}>
        <div className="dx-row">
          <span className="dx-row-label">
            <span className="role-danger-line">{canDelete ? ROLE_TEXT.deleteDescription : ROLE_TEXT.cannotDeleteHint}</span>
          </span>
          {canDelete ? (
            <span className="dx-row-control">
              <Button variant="danger" icon={<TrashIcon />} onClick={() => setAsking(true)}>
                {ROLE_TEXT.deleteRole}
              </Button>
            </span>
          ) : null}
        </div>
      </Card>
      {isAsking ? (
        <Dialog title={ROLE_TEXT.deleteTitle(role.title)} description={ROLE_TEXT.deleteDescription} size="sm" onClose={() => setAsking(false)}>
          {error === null ? null : <p className="error" role="alert">{error}</p>}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setAsking(false)}>{ROLE_TEXT.cancel}</Button>
            <Button variant="danger" isBusy={isPending} onClick={remove}>{ROLE_TEXT.deleteConfirm}</Button>
          </DialogFooter>
        </Dialog>
      ) : null}
    </>
  );
}
