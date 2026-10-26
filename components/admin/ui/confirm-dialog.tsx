"use client";

import { useState, useTransition } from "react";
import { Button } from "./button.tsx";
import { Dialog, DialogFooter } from "./dialog.tsx";
import { UI_TEXT } from "./texts.ts";

interface ConfirmDialogProps {
  readonly title: string;
  readonly text: string;
  /** The red button's label: Delete, Remove, Revoke, Reset. */
  readonly action: string;
  readonly run: () => Promise<{ readonly ok: boolean; readonly message: string }>;
  readonly onDone: (message: string) => void;
  readonly onClose: () => void;
}

/** A confirm dialog with Cancel and a destructive button; what went wrong shows as a red line above them. */
export function ConfirmDialog({ title, text, action, run, onDone, onClose }: ConfirmDialogProps) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, start] = useTransition();

  const confirm = () =>
    start(async () => {
      setError(null);
      const result = await run();
      if (result.ok) onDone(result.message);
      else setError(result.message);
    });

  return (
    <Dialog title={title} description={text} onClose={onClose} size="sm">
      {error === null ? null : <p className="error" role="alert">{error}</p>}
      <DialogFooter>
        <Button variant="ghost" onClick={onClose} autoFocus>{UI_TEXT.cancel}</Button>
        <Button variant="danger" onClick={confirm} isBusy={isPending}>{action}</Button>
      </DialogFooter>
    </Dialog>
  );
}
