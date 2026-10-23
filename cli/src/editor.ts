import { spawn } from "node:child_process";
import type { Ide } from "./constants.ts";
import { ClientError, errorMessage } from "./errors.ts";

/** The editors' own URL schemes for a Remote-SSH folder: no `code` / `cursor` command on PATH needed. */
const URL_SCHEMES: Readonly<Record<Exclude<Ide, "ssh">, string>> = { vscode: "vscode", cursor: "cursor" };
const CLI_NAMES: Readonly<Record<Exclude<Ide, "ssh">, string>> = { vscode: "code", cursor: "cursor" };
export const EDITOR_NAMES: Readonly<Record<Ide, string>> = { vscode: "VS Code", cursor: "Cursor", ssh: "SSH" };

export function remoteFolderUrl(ide: Exclude<Ide, "ssh">, alias: string, remoteDir: string): string {
  return `${URL_SCHEMES[ide]}://vscode-remote/ssh-remote+${alias}${remoteDir}?windowId=_blank`;
}

/** The same thing from a terminal, for when the URL handler is not registered. */
export function remoteFolderCommand(ide: Exclude<Ide, "ssh">, alias: string, remoteDir: string): string {
  return `${CLI_NAMES[ide]} --remote ssh-remote+${alias} ${remoteDir}`;
}

function openerFor(url: string): { readonly command: string; readonly args: readonly string[]; readonly verbatim: boolean } {
  if (process.platform === "darwin") return { command: "open", args: [url], verbatim: false };
  if (process.platform === "win32") return { command: "cmd", args: ["/c", "start", '""', `"${url}"`], verbatim: true };
  return { command: "xdg-open", args: [url], verbatim: false };
}

/** Hands the URL to the OS, which starts (or focuses) the editor. */
export function openUrl(url: string): Promise<void> {
  const { command, args, verbatim } = openerFor(url);
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "ignore", windowsVerbatimArguments: verbatim, windowsHide: true });
    child.on("error", (error) => reject(new ClientError(`Could not open ${url}: ${errorMessage(error)}`)));
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new ClientError(`${command} could not open ${url} (exit ${code})`))));
  });
}

/** Runs `ssh [options] <alias>` in this terminal: --ide ssh with a terminal attached, and forward. */
export function runSsh(alias: string, configFile: string | null, options: readonly string[] = []): Promise<number> {
  const args = [...(configFile === null ? [] : ["-F", configFile]), ...options, alias];
  return new Promise((resolve, reject) => {
    const child = spawn("ssh", args, { stdio: "inherit" });
    child.on("error", (error) => reject(new ClientError(`Could not start ssh (is the OpenSSH client installed?): ${errorMessage(error)}`)));
    child.on("exit", (code) => resolve(code ?? 1));
  });
}
