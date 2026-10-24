import { spawn } from "node:child_process";
import { ClientError, errorMessage } from "./errors.ts";

/** Runs `ssh [options] <alias>` in this terminal: --ide ssh with a terminal attached, and forward. */
export function runSsh(alias: string, configFile: string | null, options: readonly string[] = []): Promise<number> {
  const args = [...(configFile === null ? [] : ["-F", configFile]), ...options, alias];
  return new Promise((resolve, reject) => {
    const child = spawn("ssh", args, { stdio: "inherit" });
    child.on("error", (error) => reject(new ClientError(`Could not start ssh (is the OpenSSH client installed?): ${errorMessage(error)}`)));
    child.on("exit", (code) => resolve(code ?? 1));
  });
}
