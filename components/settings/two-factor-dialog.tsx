"use client";

import { useState } from "react";
import { Dialog } from "../admin/ui/dialog.tsx";
import { TWO_FACTOR_TEXT as TEXT } from "../team/security-texts.ts";
import { RecoveryCodes } from "./recovery-codes.tsx";
import { TwoFactorManage } from "./two-factor-manage.tsx";
import { TwoFactorSetup } from "./two-factor-setup.tsx";

/** What the Security card knows about the member's two-factor (lib/team/two-factor.ts, TwoFactorStatus). */
export interface TwoFactorView {
  readonly isOn: boolean;
  readonly recoveryCodesLeft: number;
  readonly isAvailable: boolean;
}

interface TwoFactorDialogProps {
  readonly status: TwoFactorView;
  /** A line for the page once something changed. */
  readonly onChanged: (message: string) => void;
  readonly onClose: () => void;
}

/** The Security card's two-factor dialog: set up when off; new recovery codes or turn off when on. */
export function TwoFactorDialog({ status, onChanged, onClose }: TwoFactorDialogProps) {
  const [codes, setCodes] = useState<readonly string[] | null>(null);
  const [wasTurnedOn, setTurnedOn] = useState(false);
  if (codes !== null) {
    const done = () => (wasTurnedOn ? onChanged(TEXT.turnedOn) : onClose());
    return (
      <Dialog title={TEXT.codesTitle} onClose={done} isDismissable={false}>
        <RecoveryCodes codes={codes} onDone={done} />
      </Dialog>
    );
  }
  if (!status.isOn) {
    const enabled = (next: readonly string[]) => {
      setTurnedOn(true);
      setCodes(next);
    };
    return (
      <Dialog title={TEXT.setUpTitle} description={TEXT.setUpText} onClose={onClose}>
        <TwoFactorSetup onEnabled={enabled} onCancel={onClose} />
      </Dialog>
    );
  }
  return (
    <Dialog title={TEXT.manageTitle} onClose={onClose}>
      <TwoFactorManage codesLeft={status.recoveryCodesLeft} onNewCodes={setCodes} onTurnedOff={() => onChanged(TEXT.turnedOff)} onClose={onClose} />
    </Dialog>
  );
}
