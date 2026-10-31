"use client";

import { useState } from "react";
import { CODING_TOOLS } from "../lib/assessment.ts";
import type { BootClock } from "./boot-progress.tsx";
import { ClockFace } from "./countdown.tsx";
import { InstructionsTab } from "./instructions-tab.tsx";
import { ToolsTab } from "./tools-tab.tsx";
import { ACTION_TEXT, ActionButtons } from "./workspace-actions.tsx";
import { type WorkspaceTabId, WorkspaceTabList } from "./workspace-tabs.tsx";
import { WorkspaceStatus } from "./workspace-status.tsx";

interface BootingPanelProps extends BootClock {
  readonly timeLimitMs: number;
}

/**
 * The workspace page while the workspace boots:
 * the clock standing at the full limit, one card titled "Starting your workspace…" with an amber
 * Booting…, in step 1 a running bar over one line and the seconds since the boot started (no phases:
 * the boot reports none and takes about 3 s), and Reset and Submit already there, greyed until it runs.
 */
export function BootingPanel({ timeLimitMs, startedAtMs, serverNowMs }: BootingPanelProps) {
  const [tab, setTab] = useState<WorkspaceTabId>("instructions");
  const greyed = { reset: { label: ACTION_TEXT.reset, isDisabled: true }, submit: { label: ACTION_TEXT.submit, isDisabled: true } };
  return (
    <>
      <ClockFace remainingMs={timeLimitMs} />
      <WorkspaceTabList selected={tab} onSelect={setTab} />
      <section className="card workspace-card">
        <WorkspaceStatus hasWorkspace={false} isResetting={false} isBooting />
        {tab === "instructions" ? (
          <InstructionsTab entry={null} isResetting={false} boot={{ startedAtMs, serverNowMs }} actions={<ActionButtons {...greyed} />} />
        ) : (
          <ToolsTab tools={CODING_TOOLS} forward={null} />
        )}
      </section>
    </>
  );
}
