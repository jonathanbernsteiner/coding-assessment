import { type EditorCli } from "./editor-locate.ts";
import { type EditorRunner } from "./editor-process.ts";
import { type DesktopIde, EDITORS, REMOTE_SSH_NAME } from "./editors.ts";
import { ClientError } from "./errors.ts";

/** The workspace folder the editor opens, behind the SSH alias connect wrote. */
export interface RemoteFolder {
  readonly alias: string;
  readonly dir: string;
  /** The task's README in the folder, opened with it so it shows first; null opens the folder alone. */
  readonly readme: string | null;
}

export interface OpenDeps {
  readonly platform: NodeJS.Platform;
  readonly locate: (ide: DesktopIde) => Promise<EditorCli | null>;
  readonly runner: EditorRunner;
  readonly write: (text: string) => void;
  /** Asks in the terminal; null when there is none (no TTY), so nothing is installed without a yes. */
  readonly ask: ((question: string) => Promise<string>) | null;
}

const YES = /^(y|yes)?$/i;

/** One call opens the folder and its README in the same remote window. */
export const openArguments = (folder: RemoteFolder): readonly string[] => [
  "--new-window",
  "--remote",
  `ssh-remote+${folder.alias}`,
  folder.dir,
  ...(folder.readme === null ? [] : [folder.readme]),
];
const installArguments = (ide: DesktopIde): readonly string[] => ["--install-extension", EDITORS[ide].remoteSshExtension];

/** Words a shell reads as they are: flags, aliases, plain paths. Anything else is quoted. */
const SHELL_SAFE = /^[A-Za-z0-9_@%+=:,./-]+$/u;
const posixQuote = (word: string) => `'${word.replaceAll("'", "'\\''")}'`;
const powerShellQuote = (word: string) => `'${word.replaceAll("'", "''")}'`;
const quoteIfNeeded = (word: string, quote: (word: string) => string) => (SHELL_SAFE.test(word) ? word : quote(word));

/**
 * A command to paste into the candidate's shell (PowerShell on Windows), always with the CLI's full
 * path. Every argument that is not a plain word is quoted: the folder and README come from the server.
 */
export function shellCommand(platform: NodeJS.Platform, cli: EditorCli, args: readonly string[]): string {
  if (platform === "win32") return ["&", `"${cli.path}"`, ...args.map((arg) => quoteIfNeeded(arg, powerShellQuote))].join(" ");
  return [posixQuote(cli.path), ...args.map((arg) => quoteIfNeeded(arg, posixQuote))].join(" ");
}

function notInstalled(ide: DesktopIde): ClientError {
  const { name, command, downloadUrl } = EDITORS[ide];
  return new ClientError(
    [
      `${name} is not installed on this machine: there is no ${command} command on PATH and no ${name} in the folders its installer uses.`,
      `Install it from ${downloadUrl} and run this command again (if it is installed somewhere else, put its ${command} command on PATH),`,
      "or run this command with --ide ssh instead, or open the Browser editor on your assessment page.",
    ].join("\n"),
  );
}

async function hasRemoteSsh(ide: DesktopIde, cli: EditorCli, deps: OpenDeps): Promise<boolean> {
  const result = await deps.runner.capture(cli.path, ["--list-extensions"]);
  if (result.code !== 0) {
    const detail = result.stderr.trim() || result.stdout.trim();
    throw new ClientError(`Could not list ${EDITORS[ide].name}'s extensions with ${cli.path} (exit ${result.code}). ${detail}`.trim());
  }
  const extension = EDITORS[ide].remoteSshExtension;
  return result.stdout.split(/\r?\n/).some((line) => line.trim().toLowerCase() === extension);
}

async function installRemoteSsh(ide: DesktopIde, cli: EditorCli, deps: OpenDeps): Promise<void> {
  const code = await deps.runner.run(cli.path, installArguments(ide));
  if (code !== 0) {
    throw new ClientError(`Installing the ${REMOTE_SSH_NAME} extension failed (exit ${code}). Run it yourself:\n  ${shellCommand(deps.platform, cli, installArguments(ide))}`);
  }
}

/** True once the extension is there: already installed, or installed now after a yes. */
async function ensureRemoteSsh(ide: DesktopIde, cli: EditorCli, deps: OpenDeps): Promise<boolean> {
  const { name, remoteSshExtension } = EDITORS[ide];
  if (await hasRemoteSsh(ide, cli, deps)) return true;
  deps.write(`${name} (${cli.path}) does not have the ${REMOTE_SSH_NAME} extension (${remoteSshExtension}) it needs to open the workspace over SSH.\n`);
  if (deps.ask === null) return false;
  const answer = await deps.ask(`Install the ${REMOTE_SSH_NAME} extension now? [Y/n] `);
  if (!YES.test(answer.trim())) return false;
  await installRemoteSsh(ide, cli, deps);
  return true;
}

function nextSteps(ide: DesktopIde, cli: EditorCli, folder: RemoteFolder, platform: NodeJS.Platform): string {
  return [
    `Install it with:\n  ${shellCommand(platform, cli, installArguments(ide))}`,
    `Then open the workspace with:\n  ${shellCommand(platform, cli, openArguments(folder))}`,
    "",
  ].join("\n");
}

async function openWithCli(ide: DesktopIde, cli: EditorCli, folder: RemoteFolder, deps: OpenDeps): Promise<void> {
  const command = shellCommand(deps.platform, cli, openArguments(folder));
  deps.write(`Opening ${EDITORS[ide].name} on ${folder.dir} over SSH with ${cli.path}. If no window opens, run:\n  ${command}\n`);
  const code = await deps.runner.run(cli.path, openArguments(folder));
  if (code !== 0) throw new ClientError(`${EDITORS[ide].name} could not open the workspace (exit ${code}). Run:\n  ${command}`);
}

/** A Cursor AppImage opens the folder itself but cannot report its extensions, so it is only reminded. */
async function openAppImage(ide: DesktopIde, cli: EditorCli, folder: RemoteFolder, deps: OpenDeps): Promise<void> {
  const { name, remoteSshExtension } = EDITORS[ide];
  deps.write(`Opening ${name} on ${folder.dir} over SSH with ${cli.path}. It needs the ${REMOTE_SSH_NAME} extension (${remoteSshExtension}): if ${name} cannot connect, install it from the Extensions view.\n`);
  await deps.runner.launch(cli.path, openArguments(folder));
}

/** The editor's CLI on this machine; throws what to do when the editor is not installed. */
export async function requireEditor(ide: DesktopIde, deps: Pick<OpenDeps, "locate">): Promise<EditorCli> {
  const cli = await deps.locate(ide);
  if (cli === null) throw notInstalled(ide);
  return cli;
}

/** Finds the editor, makes sure it has its Remote - SSH extension (asking first), and opens the workspace in a new window. */
export async function openRemoteFolder(ide: DesktopIde, folder: RemoteFolder, deps: OpenDeps): Promise<void> {
  const cli = await requireEditor(ide, deps);
  if (cli.isAppImage) return openAppImage(ide, cli, folder, deps);
  if (!(await ensureRemoteSsh(ide, cli, deps))) {
    deps.write(nextSteps(ide, cli, folder, deps.platform));
    return;
  }
  await openWithCli(ide, cli, folder, deps);
}
