#!/usr/bin/env node
import { parseArgs, USAGE } from "./args.ts";
import { connect } from "./connect.ts";
import { disconnect } from "./disconnect.ts";
import { ClientError, errorMessage } from "./errors.ts";
import { runExpire } from "./expire.ts";
import { forward } from "./forward.ts";
import { clientPaths } from "./paths.ts";
import { runProxy } from "./proxy.ts";

async function main(argv: readonly string[]): Promise<void> {
  const command = parseArgs(argv);
  const paths = clientPaths(process.env, "files" in command ? command.files : undefined);
  switch (command.kind) {
    case "connect":
      return connect(paths, command);
    case "forward":
      return forward(paths, command);
    case "disconnect": {
      const removed = await disconnect(paths, command.token);
      process.stdout.write(removed.length === 0 ? "No Coding Assessment workspace was connected.\n" : `Removed ${removed.join(", ")} from ${paths.sshConfig}.\n`);
      return;
    }
    case "proxy":
      // stdin keeps the process alive after the tunnel closes; ssh waits for the proxy to exit.
      await runProxy(paths, command.alias);
      return process.exit(0);
    case "expire":
      return runExpire(paths, command.alias);
    case "help":
      process.stdout.write(`${USAGE}\n`);
  }
}

main(process.argv.slice(2)).catch((error: unknown) => {
  process.stderr.write(`${error instanceof ClientError ? error.message : `Unexpected error: ${errorMessage(error)}`}\n`);
  process.exit(1);
});
