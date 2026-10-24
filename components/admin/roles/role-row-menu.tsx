"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { markFilledAction, reopenRoleAction } from "../../../app/r/roles/actions.ts";
import { roleSettingsPath } from "../../../lib/challenges/roles.ts";
import type { Role } from "../../../lib/roles/schema.ts";
import { SettingsIcon } from "../ui/icons.tsx";
import { Menu, type MenuItem } from "../ui/menu.tsx";
import { CircleCheckIcon, RotateIcon } from "./role-icons.tsx";
import { ROLE_TEXT } from "./texts.ts";

export type RoleRowView = Pick<Role, "id" | "title" | "version" | "isOpen">;

/** The row's "…" menu on the roles list: Edit role (the Settings tab), then Mark as filled or Reopen role. */
export function RoleRowMenu({ role }: { readonly role: RoleRowView }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [, startAction] = useTransition();
  const items: readonly MenuItem[] = [
    { id: "edit", label: ROLE_TEXT.editRole, icon: <SettingsIcon />, href: roleSettingsPath(role.id) },
    role.isOpen ? { id: "fill", label: ROLE_TEXT.markFilled, icon: <CircleCheckIcon /> } : { id: "reopen", label: ROLE_TEXT.reopen, icon: <RotateIcon /> },
  ];
  const select = (id: string) => {
    if (id !== "fill" && id !== "reopen") return;
    startAction(async () => {
      const result = await (id === "fill" ? markFilledAction(role.id, role.version) : reopenRoleAction(role.id, role.version));
      if (!result.ok) return setError(result.message);
      setError(null);
      router.refresh();
    });
  };
  return (
    <span className="role-row-actions">
      {error === null ? null : <span className="ui-field-error" role="alert">{error}</span>}
      <Menu label={ROLE_TEXT.menu(role.title)} items={items} onSelect={select} />
    </span>
  );
}
