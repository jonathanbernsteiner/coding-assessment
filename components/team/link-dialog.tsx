"use client";

import type { LinkDelivery } from "../../lib/team/link-delivery.ts";
import type { LinkPurpose } from "../../lib/team/schema.ts";
import { Button } from "../admin/ui/button.tsx";
import { Dialog, DialogFooter } from "../admin/ui/dialog.tsx";
import { LinkBox } from "./link-box.tsx";
import { TEAM_TEXT } from "./texts.ts";

/** A link an action just issued, for the dialog to show. */
export interface ShownLink {
  readonly name: string;
  readonly purpose: LinkPurpose;
  readonly delivery: LinkDelivery;
}

export function LinkDialog({ link, onClose }: { readonly link: ShownLink; readonly onClose: () => void }) {
  const title = link.purpose === "setup" ? TEAM_TEXT.linkTitle(link.name) : TEAM_TEXT.resetLinkTitle(link.name);
  return (
    <Dialog title={title} onClose={onClose} size="lg">
      <LinkBox delivery={link.delivery} purpose={link.purpose} />
      <DialogFooter>
        <Button variant="primary" onClick={onClose}>{TEAM_TEXT.close}</Button>
      </DialogFooter>
    </Dialog>
  );
}
