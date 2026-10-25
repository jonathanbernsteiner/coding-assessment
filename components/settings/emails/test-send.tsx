"use client";

import { useState, useTransition } from "react";
import { sendTestEmailAction } from "../../../app/r/settings/emails/actions.ts";
import type { SenderSettings } from "../../../lib/mail/email-settings-schema.ts";
import type { EmailTemplate, EmailType } from "../../../lib/mail/email-types.ts";
import type { TestEmailOutcome } from "../../../lib/mail/test-email.ts";
import { Button } from "../../admin/ui/button.tsx";
import { Dialog, DialogFooter } from "../../admin/ui/dialog.tsx";
import { EmailPreview } from "./email-preview.tsx";
import { EMAILS_TEXT } from "./texts.ts";

interface TestSendProps {
  readonly type: EmailType;
  readonly label: string;
  /** The template as on screen; a test sends what the owner sees. */
  readonly draft: EmailTemplate;
  readonly sender: SenderSettings;
  readonly senderAddress: string | null;
  /** While the draft has problems or someone cannot send. */
  readonly isDisabled: boolean;
}

const TEXT = EMAILS_TEXT.test;

type Shown = { readonly kind: "sent"; readonly to: string } | { readonly kind: "error"; readonly message: string } | null;

/** "Send a test to me": the result as one line; when nothing went out, the rendered email in a dialog with the reason. */
export function TestSend({ type, label, draft, sender, senderAddress, isDisabled }: TestSendProps) {
  const [shown, setShown] = useState<Shown>(null);
  const [notSent, setNotSent] = useState<Extract<TestEmailOutcome, { outcome: "not-sent" }> | null>(null);
  const [isPending, startSend] = useTransition();
  const send = () =>
    startSend(async () => {
      const result = await sendTestEmailAction(type, draft);
      if (!result.ok) return setShown({ kind: "error", message: result.message });
      if (result.result.outcome === "sent") return setShown({ kind: "sent", to: result.result.to });
      setShown(null);
      setNotSent(result.result);
    });
  return (
    <>
      <div className="emails-test">
        <Button variant="secondary" size="sm" isBusy={isPending} disabled={isDisabled} onClick={send}>{isPending ? TEXT.sending : TEXT.button}</Button>
        {shown?.kind === "sent" ? <span className="settings-saved" role="status">{TEXT.sent(shown.to)}</span> : null}
        {shown?.kind === "error" ? <span className="settings-failed" role="alert">{shown.message}</span> : null}
      </div>
      {notSent === null ? null : (
        <Dialog title={TEXT.dialogTitle(label)} description={notSent.reason} size="lg" onClose={() => setNotSent(null)}>
          <EmailPreview email={notSent.email} sender={sender} senderAddress={senderAddress} title={TEXT.dialogTitle(label)} />
          <DialogFooter>
            <Button variant="secondary" onClick={() => setNotSent(null)}>{TEXT.close}</Button>
          </DialogFooter>
        </Dialog>
      )}
    </>
  );
}
