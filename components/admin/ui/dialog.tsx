"use client";

import { type ReactNode, useEffect, useId, useRef } from "react";
import { classNames } from "./class-names.ts";
import { CloseIcon } from "./icons.tsx";

/** The X's name; not "Close", which the dialogs' own Close buttons carry. */
const DISMISS_LABEL = "Dismiss";

interface DialogProps {
  readonly title: string;
  /** One line under the title, e.g. "Correct this candidate's name or email." */
  readonly description?: string;
  readonly onClose: () => void;
  /** sm 448 px (details), md 512 px (invite), lg 640 px. */
  readonly size?: "sm" | "md" | "lg";
  /** False: no X and Escape does nothing; only the dialog's own button closes it (the one-time recovery codes). */
  readonly isDismissable?: boolean;
  readonly children: ReactNode;
}

/** A native modal dialog, open while mounted: focus stays inside and Escape closes it. */
export function Dialog({ title, description, onClose, size = "md", isDismissable = true, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);
  const isDismissableRef = useRef(isDismissable);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    onCloseRef.current = onClose;
    isDismissableRef.current = isDismissable;
  });

  useEffect(() => {
    const dialog = ref.current;
    if (dialog === null) return;
    // Only a dialog that really is closed reports it (Escape); unmounting just removes it from the page.
    const handleClose = () => {
      if (!dialog.open) onCloseRef.current();
    };
    const handleCancel = (event: Event) => {
      if (!isDismissableRef.current) event.preventDefault();
    };
    dialog.addEventListener("close", handleClose);
    dialog.addEventListener("cancel", handleCancel);
    if (!dialog.open) dialog.showModal();
    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.removeEventListener("cancel", handleCancel);
    };
  }, []);

  return (
    <dialog ref={ref} className={classNames("ui-dialog", `ui-dialog--${size}`)} aria-labelledby={titleId} aria-describedby={description === undefined ? undefined : descriptionId}>
      <div className="ui-dialog-body">
        {isDismissable ? (
          <button type="button" className="ui-dialog-dismiss" aria-label={DISMISS_LABEL} onClick={onClose}>
            <CloseIcon />
          </button>
        ) : null}
        <div className="ui-dialog-head">
          <h2 id={titleId}>{title}</h2>
          {description === undefined ? null : <p id={descriptionId} className="ui-dialog-description">{description}</p>}
        </div>
        {children}
      </div>
    </dialog>
  );
}

/** The dialog's buttons, right aligned: Cancel first, the main action last. */
export function DialogFooter({ children }: { readonly children: ReactNode }) {
  return <div className="ui-dialog-footer">{children}</div>;
}
