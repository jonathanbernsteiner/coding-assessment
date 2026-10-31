import { type ClientSource, CONNECT_LABEL, connectCommand, type DesktopEditorId, type OsId } from "../lib/editor-commands.ts";
import { CommandLine } from "./command-line.tsx";

interface DesktopCommandsProps {
  readonly token: string;
  readonly editor: DesktopEditorId;
  readonly os: OsId;
  readonly source: ClientSource;
}

/**
 * One labelled line for VS Code, Cursor or SSH: npx fetches the latest client
 * and connects, the way the chosen OS's shell runs it. The Node.js note is cut: the client itself
 * says so when Node.js is too old.
 */
export function DesktopCommands({ token, editor, os, source }: DesktopCommandsProps) {
  return (
    <div className="desktop-commands">
      <CommandLine label={CONNECT_LABEL[editor]} command={connectCommand(source, token, editor, os)} />
    </div>
  );
}
