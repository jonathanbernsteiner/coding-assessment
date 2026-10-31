"use client";

import { useState } from "react";
import { PermissionsCheck } from "./permissions/permissions-check.tsx";
import { PhoneStop } from "./phone-stop.tsx";
import { StartCard } from "./start-card.tsx";

interface StartFlowProps {
  readonly token: string;
  readonly lastError: string | null;
  /** Bumps on every saved change, so the start card never keeps errors of an older invite state. */
  readonly version: number;
  readonly timeLimitMs: number;
  readonly retentionMonths: number | null;
  /** Desktop editors off: the disclosure names only the browser. */
  readonly isBrowserOnly?: boolean;
}

/**
 * The permissions check comes first, then the workspace disclosure and Start workspace.
 * A phone or tablet stops at a card saying to switch to a computer (app/globals.css picks which shows).
 */
export function StartFlow({ token, lastError, version, timeLimitMs, retentionMonths, isBrowserOnly = false }: StartFlowProps) {
  const [isChecked, setChecked] = useState(false);
  return (
    <>
      <PhoneStop />
      <div className="computer-only">
        {isChecked ? (
          <StartCard key={version} token={token} lastError={lastError} timeLimitMs={timeLimitMs} retentionMonths={retentionMonths} isBrowserOnly={isBrowserOnly} />
        ) : (
          <PermissionsCheck onContinue={() => setChecked(true)} />
        )}
      </div>
    </>
  );
}
