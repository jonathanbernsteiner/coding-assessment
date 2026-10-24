import { connectHost } from "./connect.ts";
import { runSsh } from "./ssh-session.ts";
import type { ClientPaths } from "./paths.ts";

export interface ForwardOptions {
  readonly token: string;
  readonly port: number;
  readonly server: string;
}

/**
 * Opens a port of the workspace on this machine's localhost (for the browser editor, which cannot
 * forward ports itself). Runs until Ctrl+C. VS Code and Cursor over SSH forward ports on their own.
 */
export async function forward(paths: ClientPaths, options: ForwardOptions): Promise<void> {
  const { alias } = await connectHost(paths, options.token, options.server);
  const { port } = options;
  process.stdout.write(`Forwarding http://localhost:${port} to port ${port} in your workspace. Press Ctrl+C to stop.\n`);
  const configFile = paths.isCustomSshConfig ? paths.sshConfig : null;
  process.exitCode = await runSsh(alias, configFile, ["-N", "-o", "ExitOnForwardFailure=yes", "-L", `${port}:127.0.0.1:${port}`]);
}
