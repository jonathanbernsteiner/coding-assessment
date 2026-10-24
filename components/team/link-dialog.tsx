"use client";

import { useState, useTransition } from "react";
import { passwordLinkAction } from "../../app/r/settings/team/actions.ts";
import type { LinkDelivery } from "../../lib/team/link-delivery.ts";
import type { LinkPurpose } from "../../lib/team/schema.ts";
import { Button } from "../admin/ui/button.tsx";
import { Dialog, DialogFooter } from "../admin/ui/dialog.tsx";
import { LinkBox } from "./link-box.tsx";
import { TEAM_TEXT } from "./texts.ts";

/** A link an action just issued, for the dialog to show. */
export interface ShownLink {
  readonly memberId: string;
  readonly name: string;
  readonly purpose: LinkPurpose;
  readonly delivery: LinkDelivery;
}

interface LinkDialogProps {
  readonly link: ShownLink;
  /** "Email the link" shows only while email is set up. */
  readonly isMailReady: boolean;
  readonly onClose: () => void;
}

/** The setup or reset link: Copy link, and Email the link when email is set up (a fresh link goes out; the shown one stops working). */
export function LinkDialog({ link, isMailReady, onClose }: LinkDialogProps) {
  const [delivery, setDelivery] = useState<LinkDelivery>(link.delivery);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startEmail] = useTransition();
  const title = link.purpose === "setup" ? TEAM_TEXT.linkTitle(link.name) : TEAM_TEXT.resetLinkTitle(link.name);
  const canEmail = isMailReady && delivery.method === "copy";

  const email = () =>
    startEmail(async () => {
      setError(null);
      const result = await passwordLinkAction(link.memberId, true);
      if (result.ok) setDelivery(result.delivery);
      else setError(result.message);
    });

  return (
    <Dialog title={title} onClose={onClose} size="lg">
      <LinkBox delivery={delivery} purpose={link.purpose} />
      {error === null ? null : <p className="error" role="alert">{error}</p>}
      <DialogFooter>
        {canEmail ? <Button onClick={email} isBusy={isPending}>{isPending ? TEAM_TEXT.emailing : TEAM_TEXT.emailLink}</Button> : null}
        <Button variant="primary" onClick={onClose}>{TEAM_TEXT.close}</Button>
      </DialogFooter>
    </Dialog>
  );
}
