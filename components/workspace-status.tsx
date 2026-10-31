import type { ReactNode } from "react";
import { CANDIDATE_TEXT } from "./candidate-texts.ts";
import { StateChip } from "./state-chip.tsx";

interface WorkspaceStatusProps {
  readonly hasWorkspace: boolean;
  readonly isResetting: boolean;
  /** Boot is running: "Starting your workspace… Booting…". */
  readonly isBooting?: boolean;
  /** The last submit or entry failed: the workspace is not claimed to be connected. */
  readonly hasError?: boolean;
}

/**
 * The workspace card's header: the state as the card's title, its chip at
 * the right. "The workspace is up" with a green Connected; "Starting your workspace…" with an amber
 * Booting…; one state at a time.
 */
export function WorkspaceStatus({ hasWorkspace, isResetting, isBooting = false, hasError = false }: WorkspaceStatusProps) {
  if (isBooting) return <Header title={CANDIDATE_TEXT.workspaceStarting} chip={<StateChip tone="amber" mark="dot">{CANDIDATE_TEXT.booting}</StateChip>} />;
  if (isResetting) return <Header title={CANDIDATE_TEXT.workspaceResetting} chip={null} />;
  if (!hasWorkspace) return <Header title={CANDIDATE_TEXT.noWorkspace} chip={null} />;
  if (hasError) return <Header title={CANDIDATE_TEXT.workspaceUnreachable} chip={<StateChip tone="amber" mark="dot">{CANDIDATE_TEXT.notConnected}</StateChip>} />;
  return <Header title={CANDIDATE_TEXT.workspaceReady} chip={<StateChip tone="green" mark="dot">{CANDIDATE_TEXT.connected}</StateChip>} />;
}

function Header({ title, chip }: { readonly title: string; readonly chip: ReactNode }) {
  return (
    <header className="workspace-status workspace-card-head">
      <h2>{title}</h2>
      {chip}
    </header>
  );
}
