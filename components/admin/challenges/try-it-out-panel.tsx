"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { startTestRunAction } from "../../../app/r/assessments/[id]/actions.ts";
import type { TestRunRow } from "../../../lib/challenges/test-run-rows.ts";
import { Button } from "../ui/button.tsx";
import { Card } from "../ui/card.tsx";
import { TestRunsTable } from "./test-runs-table.tsx";
import { CHALLENGE_TEXT } from "./texts.ts";

type Outcome = { readonly kind: "opened"; readonly token: string } | { readonly kind: "blocked"; readonly link: string } | { readonly kind: "failed"; readonly message: string } | null;

/**
 * The tab is opened inside the click, while the browser still counts it as the user's: opening it
 * after the action returns would be blocked as a popup. It is pointed at the link once there is one.
 */
function openBlankTab(): Window | null {
  const tab = window.open("about:blank", "_blank");
  if (tab !== null) tab.opener = null;
  return tab;
}

function OutcomeLine({ outcome }: { readonly outcome: Outcome }) {
  if (outcome === null) return null;
  if (outcome.kind === "opened") return <p role="status" className="muted">{CHALLENGE_TEXT.tryOpened}</p>;
  if (outcome.kind === "failed") return <p role="alert" className="error">{outcome.message}</p>;
  return (
    <p role="status">
      {CHALLENGE_TEXT.tryBlocked}{" "}
      <a href={outcome.link} target="_blank" rel="noopener noreferrer">
        {CHALLENGE_TEXT.tryOpen}
      </a>
    </p>
  );
}

interface TryItOutPanelProps {
  readonly challengeId: string;
  readonly rows: readonly TestRunRow[];
  /** Null when a run can start; the reason otherwise (no questions yet). */
  readonly blockedReason: string | null;
}

/** The Test runs tab: the card with its three lines and the primary button, then "Runs you started". */
export function TryItOutPanel({ challengeId, rows, blockedReason }: TryItOutPanelProps) {
  const router = useRouter();
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [isPending, startRun] = useTransition();

  const start = () => {
    const tab = openBlankTab();
    startRun(async () => {
      setOutcome(null);
      const result = await startTestRunAction(challengeId);
      if (!result.ok) {
        tab?.close();
        setOutcome({ kind: "failed", message: result.message });
        return;
      }
      if (tab === null) setOutcome({ kind: "blocked", link: result.link });
      else {
        tab.location.href = result.link;
        setOutcome({ kind: "opened", token: result.token });
      }
      router.refresh();
    });
  };

  return (
    <div className="challenge-try">
      <Card title={CHALLENGE_TEXT.tryTitle}>
        <div className="challenge-try-body">
          {CHALLENGE_TEXT.tryLines.map((line) => (
            <p key={line}>{line}</p>
          ))}
          <Button variant="secondary" className="challenge-try-start" onClick={start} isBusy={isPending} disabled={blockedReason !== null} title={blockedReason ?? undefined}>
            {isPending ? CHALLENGE_TEXT.tryStarting : rows.length === 0 ? CHALLENGE_TEXT.tryButton : CHALLENGE_TEXT.tryAnother}
          </Button>
          {blockedReason === null ? null : <p className="muted">{blockedReason}</p>}
          {/* "The candidate page is open in another tab." only while that run is still listed */}
          <OutcomeLine outcome={outcome?.kind === "opened" && !rows.some((row) => row.token === outcome.token) ? null : outcome} />
        </div>
      </Card>
      <Card title={CHALLENGE_TEXT.runs.title} padding="none">
        <TestRunsTable rows={rows} />
      </Card>
    </div>
  );
}
