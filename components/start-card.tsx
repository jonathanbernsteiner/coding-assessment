"use client";

import { useRef, useState, useTransition } from "react";
import { bootAction } from "../app/c/[token]/actions.ts";
import { COMPANY } from "../lib/assessment.ts";
import { BootingPanel } from "./booting-panel.tsx";
import { RecordingDialog } from "./recording-dialog.tsx";

interface StartCardProps {
  readonly token: string;
  readonly lastError: string | null;
  /** For the clock the booting workspace page shows, standing at the full limit. */
  readonly timeLimitMs: number;
  /** How long the walkthrough video is kept (Settings > Organisation), for the "what is recorded" dialog. */
  readonly retentionMonths: number | null;
  /** Setup › Desktop editors off: the workspace opens in the browser only, so the lead says so. */
  readonly isBrowserOnly?: boolean;
}

/** The lead; with desktop editors off it names only the browser. */
export const START_LEAD = {
  hosted: `${COMPANY} runs a remote development container for this assessment.`,
  editors: "Connect with VS Code, Cursor or plain SSH, or work in the browser editor.",
  browserOnly: "You work in the browser editor.",
} as const;

/**
 * "Your workspace": the monitoring consent, then Start workspace, then the workspace page booting.
 * After a boot that failed (or a workspace stopped unopened) the box stays ticked: the candidate
 * agreed already, and Start workspace is one click away again.
 */
export function StartCard({ token, lastError, timeLimitMs, retentionMonths, isBrowserOnly = false }: StartCardProps) {
  const [agreed, setAgreed] = useState(lastError !== null);
  const [error, setError] = useState(lastError);
  const [isBooting, startBoot] = useTransition();
  const dialogRef = useRef<HTMLDialogElement>(null);

  const boot = () =>
    startBoot(async () => {
      setError(null);
      const result = await bootAction(token);
      if (!result.ok) setError(result.message);
    });

  if (isBooting) return <BootingPanel timeLimitMs={timeLimitMs} />;
  return (
    <section className="card">
      <h2>Your workspace</h2>
      <p>
        {START_LEAD.hosted} {isBrowserOnly ? START_LEAD.browserOnly : START_LEAD.editors}
      </p>
      <label className="consent">
        <input
          type="checkbox"
          checked={agreed}
          onChange={(event) => setAgreed(event.target.checked)}
        />
        <span>
          I&apos;ve reviewed{" "}
          <button type="button" className="link-button" onClick={() => dialogRef.current?.showModal()}>
            what the workspace records
          </button>{" "}
          and agree to continue
        </span>
      </label>
      {/* Under a divider, Start workspace across the card's width, or the hint in its slot. */}
      <div className="card-foot">
        {agreed ? (
          <button type="button" className="button primary wide" onClick={boot}>
            Start workspace
          </button>
        ) : (
          <p className="muted card-foot-hint">Please give your consent first.</p>
        )}
      </div>
      {error ? <p role="alert" className="error">{error}</p> : null}
      <RecordingDialog ref={dialogRef} retentionMonths={retentionMonths} />
    </section>
  );
}
