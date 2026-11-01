import type { ReactNode } from "react";
import type { ClientSource } from "../lib/editor-commands.ts";
import { type BootClock, BootProgress } from "./boot-progress.tsx";
import { EditorPicker } from "./editor-picker.tsx";

/** What step 1 needs to let the candidate in: browser link and the desktop editor commands. */
export interface WorkspaceEntry {
  readonly token: string;
  readonly openHref: string;
  readonly source: ClientSource;
  readonly hasDesktopAccess: boolean;
  /** The assessment's Setup switched Desktop editors off: the picker offers the browser alone. */
  readonly isBrowserOnly?: boolean;
}

interface InstructionsTabProps {
  /** Null when no workspace runs (a reset failed, or it is still booting). */
  readonly entry: WorkspaceEntry | null;
  readonly isResetting: boolean;
  /** Set while the boot runs: step 1 shows a running bar and the seconds since this start. */
  readonly boot?: BootClock;
  /** A submit or reset is under way: Open workspace is greyed out meanwhile. */
  readonly isEntryLocked?: boolean;
  /** Reset workspace and Submit assessment, under step 3. */
  readonly actions: ReactNode;
}

function EnterWorkspace({ entry, isResetting, boot, isEntryLocked = false }: Omit<InstructionsTabProps, "actions">) {
  if (boot !== undefined) return <BootProgress {...boot} />;
  if (isResetting) return <p className="muted">Your workspace is being reset. This takes a few seconds.</p>;
  if (entry === null) return <p className="muted">There is no workspace running. Use Reset workspace to get a new one.</p>;
  return <EditorPicker {...entry} isLocked={isEntryLocked} />;
}

/** The three steps: enter the workspace, build, submit; a divider under step 1. The card is the panel's. */
export function InstructionsTab({ entry, isResetting, boot, isEntryLocked = false, actions }: InstructionsTabProps) {
  return (
    <div className="workspace-card-body">
      <ol className="steps workspace-steps">
        <li>
          <h3>Enter the workspace</h3>
          <EnterWorkspace entry={entry} isResetting={isResetting} boot={boot} isEntryLocked={isEntryLocked} />
        </li>
        <li>
          <h3>Build your solution</h3>
          <p className="muted">Work on the task and commit as you go; the history is part of what reviewers see.</p>
        </li>
        <li>
          <h3>Submit</h3>
          <p className="muted">Once you&apos;re finished working, submit below.</p>
        </li>
      </ol>
      {actions}
    </div>
  );
}
