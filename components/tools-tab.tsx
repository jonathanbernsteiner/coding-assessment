import type { CodingTool } from "../lib/assessment.ts";
import { APP_PORT, type ClientSource } from "../lib/editor-commands.ts";
import { ForwardCommand } from "./forward-command.tsx";
import { ToolChip } from "./tool-chip.tsx";

/** What the port forwarding line needs: where the client comes from and the invite. */
export interface ForwardTarget {
  readonly source: ClientSource;
  readonly token: string;
}

interface ToolsTabProps {
  readonly tools: readonly CodingTool[];
  /** The browser editor's port forwarding; null when the workspace has no SSH. */
  readonly forward: ForwardTarget | null;
}

/** The AI tools tab: the four AI CLIs as chips, then how to view the app from the browser editor. */
export function ToolsTab({ tools, forward }: ToolsTabProps) {
  return (
    <div className="workspace-card-body">
      <p>
        These AI assistants are preinstalled. Start one from a workspace terminal and log in with an account of your own:
      </p>
      <ul className="tool-chips">
        {tools.map((tool) => (
          <li key={tool.command}>
            <ToolChip tool={tool} />
          </li>
        ))}
      </ul>
      {forward === null ? null : (
        <>
          <h3>Opening a running app from the browser editor</h3>
          <p className="muted">
            Run this on your computer, then start the app in the workspace and open http://localhost:{APP_PORT}. VS Code and
            Cursor over SSH forward ports by themselves.
          </p>
          <ForwardCommand source={forward.source} token={forward.token} />
        </>
      )}
    </div>
  );
}
