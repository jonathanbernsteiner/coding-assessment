"use client";

import { useRouter } from "next/navigation";
import { type ReactNode, useCallback, useState } from "react";
import type { CodingTool } from "../lib/assessment.ts";
import { USER_MESSAGES } from "../lib/services/errors.ts";
import { AutoRefresh } from "./auto-refresh.tsx";
import { CANDIDATE_TEXT } from "./candidate-texts.ts";
import { ClockFace, Countdown } from "./countdown.tsx";
import { InstructionsTab, type WorkspaceEntry } from "./instructions-tab.tsx";
import { ToolsTab } from "./tools-tab.tsx";
import { StateChip } from "./state-chip.tsx";
import { WorkspaceActions } from "./workspace-actions.tsx";
import { WorkspaceStatus } from "./workspace-status.tsx";
import { type WorkspaceTabId, WorkspaceTabList } from "./workspace-tabs.tsx";

/** Once time is up, each refresh retries the automatic submit; no need to hammer it. */
const TIME_UP_REFRESH_MS = 5_000;
/** Until the first entry the page checks for it, so a desktop editor's connect starts the clock here too. */
const WAITING_REFRESH_MS = 3_000;

interface WorkspacePanelProps {
  readonly token: string;
  readonly entry: WorkspaceEntry | null;
  readonly isResetting: boolean;
  readonly lastError: string | null;
  /** Null until the candidate first enters the workspace: the clock waits at the full limit. */
  readonly endsAtMs: number | null;
  readonly timeLimitMs: number;
  readonly serverNowMs: number;
  readonly tools: readonly CodingTool[];
  /** A test run's Live activity for the team member trying it; null for a candidate. */
  readonly capture?: ReactNode;
}

/**
 * Time is up: the work is being collected and nothing is left to do, so the page shows only that. Each refresh retries the submit.
 */
function TimeUp({ hasError, isResetting }: { readonly hasError: boolean; readonly isResetting: boolean }) {
  return (
    <>
      <section className="card">
        <p className="workspace-status" role="status">
          <span>{hasError ? USER_MESSAGES.timeUpSavingRetry : USER_MESSAGES.timeUpSaving}</span>
          <StateChip tone="slate" mark="dot">{CANDIDATE_TEXT.submitting}</StateChip>
        </p>
      </section>
      {isResetting ? <AutoRefresh /> : <AutoRefresh intervalMs={TIME_UP_REFRESH_MS} />}
    </>
  );
}

/** The running assessment: countdown, Instructions and AI tools tabs, Reset and Submit. */
export function WorkspacePanel(props: WorkspacePanelProps) {
  const router = useRouter();
  const [tab, setTab] = useState<WorkspaceTabId>("instructions");
  const [isActing, setActing] = useState(false);
  const [isTimeUp, setTimeUp] = useState(props.endsAtMs !== null && props.endsAtMs <= props.serverNowMs);
  const isWaiting = props.endsAtMs === null;

  // The server submits automatically on the next request once time is up; ask for one now.
  const handleElapsed = useCallback(() => {
    setTimeUp(true);
    router.refresh();
  }, [router]);

  if (isTimeUp) return <TimeUp hasError={props.lastError !== null} isResetting={props.isResetting} />;
  return (
    <>
      {props.endsAtMs === null ? (
        <ClockFace remainingMs={props.timeLimitMs} />
      ) : (
        <Countdown endsAtMs={props.endsAtMs} serverNowMs={props.serverNowMs} onElapsed={handleElapsed} />
      )}
      <WorkspaceTabList selected={tab} onSelect={setTab} />

      {/* One card: the state as its title, the tab's content, Reset and Submit, a test run's Live activity. */}
      <section className="card workspace-card">
        <WorkspaceStatus hasWorkspace={props.entry !== null} isResetting={props.isResetting} hasError={props.lastError !== null} />
        {tab === "instructions" ? (
          <InstructionsTab
            entry={props.entry}
            isResetting={props.isResetting}
            isEntryLocked={isActing}
            actions={<WorkspaceActions token={props.token} isLocked={props.isResetting} lastError={props.lastError} onBusyChange={setActing} />}
          />
        ) : (
          <ToolsTab tools={props.tools} forward={props.entry?.hasDesktopAccess ? { source: props.entry.source, token: props.entry.token } : null} />
        )}
        {props.capture ?? null}
      </section>

      {props.isResetting ? <AutoRefresh /> : null}
      {isWaiting && !props.isResetting ? <AutoRefresh intervalMs={WAITING_REFRESH_MS} /> : null}
    </>
  );
}
