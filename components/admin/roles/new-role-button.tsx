"use client";

import { useState } from "react";
import type { KnownChoices } from "../../../lib/roles/options.ts";
import { Button } from "../ui/button.tsx";
import { NewRoleDialog } from "./new-role-dialog.tsx";
import { PlusIcon } from "../board/board-icons.tsx";
import { ROLE_TEXT } from "./texts.ts";

/** The roles list's one primary button, in the topbar: opens New role with the teams and locations on offer. */
export function NewRoleButton({ known }: { readonly known: KnownChoices }) {
  const [isOpen, setOpen] = useState(false);
  return (
    <>
      <Button variant="primary" size="sm" icon={<PlusIcon />} onClick={() => setOpen(true)}>
        {ROLE_TEXT.newRole}
      </Button>
      {isOpen ? <NewRoleDialog known={known} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
