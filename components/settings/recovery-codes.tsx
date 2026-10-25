"use client";

import { useCopy } from "../use-copy.ts";
import { Button } from "../admin/ui/button.tsx";
import { DialogFooter } from "../admin/ui/dialog.tsx";
import { TWO_FACTOR_TEXT as TEXT } from "../team/security-texts.ts";

interface RecoveryCodesProps {
  readonly codes: readonly string[];
  readonly onDone: () => void;
}

/** The recovery codes, shown this once: the list, Copy codes, and "I saved them". */
export function RecoveryCodes({ codes, onDone }: RecoveryCodesProps) {
  const { state, copy } = useCopy(codes.join("\n"));
  return (
    <>
      <p>{TEXT.codesText}</p>
      <ul className="two-factor-codes" aria-label={TEXT.codesTitle}>
        {codes.map((code) => <li key={code}>{code}</li>)}
      </ul>
      <DialogFooter>
        <Button onClick={copy}>{state === "copied" ? TEXT.copied : TEXT.copyCodes}</Button>
        <Button variant="primary" onClick={onDone}>{TEXT.savedCodes}</Button>
      </DialogFooter>
    </>
  );
}
