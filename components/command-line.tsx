import { CommandText } from "./command-text.tsx";
import { CopyButton } from "./copy-button.tsx";

interface CommandLineProps {
  /** The line above the command, e.g. "Open the workspace with VS Code". */
  readonly label?: string;
  readonly command: string;
}

/** One command in a box with its copy button, under an optional label. The text wraps only at its spaces (CommandText). */
export function CommandLine({ label, command }: CommandLineProps) {
  return (
    <div className="command-block">
      {label ? <p className="command-label">{label}</p> : null}
      <div className="command">
        <CommandText command={command} />
        <CopyButton text={command} />
      </div>
    </div>
  );
}
