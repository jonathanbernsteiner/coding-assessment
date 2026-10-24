"use client";

import { useState } from "react";
import { Button } from "../ui/button.tsx";
import { NewRoleDialog } from "./new-role-dialog.tsx";
import { PlusIcon } from "./role-icons.tsx";
import { ROLE_TEXT } from "./texts.ts";

/** The roles list's one primary button, in the topbar: opens New role. */
export function NewRoleButton() {
  const [isOpen, setOpen] = useState(false);
  return (
    <>
      <Button variant="primary" size="sm" icon={<PlusIcon />} onClick={() => setOpen(true)}>
        {ROLE_TEXT.newRole}
      </Button>
      {isOpen ? <NewRoleDialog onClose={() => setOpen(false)} /> : null}
    </>
  );
}
