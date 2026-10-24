import { spawn, type SpawnOptions } from "node:child_process";
import { EDITOR_CLI_TIMEOUT_MS } from "./constants.ts";
import { ClientError, errorMessage } from "./errors.ts";

/** What a hidden run of the editor's CLI printed. */
export interface CliResult {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
}

/** Runs the editor's CLI; a fake in tests. */
export interface EditorRunner {
  /** Output captured, for --list-extensions. */
  readonly capture: (file: string, args: readonly string[]) => Promise<CliResult>;
  /** Output shown in this terminal, for --install-extension and opening the folder; resolves with the exit code. */
  readonly run: (file: string, args: readonly string[]) => Promise<number>;
  /** Started and left running (an AppImage is the editor itself, so it does not exit). */
  readonly launch: (file: string, args: readonly string[]) => Promise<void>;
}

export interface SpawnPlan {
  readonly command: string;
  readonly args: readonly string[];
  readonly verbatim: boolean;
}

const WINDOWS_SCRIPT = /\.(cmd|bat)$/i;

/** Windows runs code.cmd / cursor.cmd only through cmd.exe, with every part quoted (paths have spaces). */
export function spawnPlan(platform: NodeJS.Platform, file: string, args: readonly string[], comSpec = "cmd.exe"): SpawnPlan {
  if (platform !== "win32" || !WINDOWS_SCRIPT.test(file)) return { command: file, args, verbatim: false };
  const line = [file, ...args].map((part) => `"${part}"`).join(" ");
  return { command: comSpec, args: ["/d", "/s", "/c", `"${line}"`], verbatim: true };
}

function start(platform: NodeJS.Platform, file: string, args: readonly string[], options: SpawnOptions) {
  const plan = spawnPlan(platform, file, args, process.env.ComSpec);
  return spawn(plan.command, [...plan.args], { ...options, windowsVerbatimArguments: plan.verbatim, windowsHide: true });
}

const couldNotStart = (file: string, error: unknown) => new ClientError(`Could not start ${file}: ${errorMessage(error)}`);

function capture(platform: NodeJS.Platform, file: string, args: readonly string[]): Promise<CliResult> {
  return new Promise((resolve, reject) => {
    const child = start(platform, file, args, { stdio: ["ignore", "pipe", "pipe"], timeout: EDITOR_CLI_TIMEOUT_MS });
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    child.stdout?.on("data", (chunk: Buffer) => stdout.push(chunk));
    child.stderr?.on("data", (chunk: Buffer) => stderr.push(chunk));
    child.on("error", (error) => reject(couldNotStart(file, error)));
    child.on("close", (code, signal) => {
      if (signal !== null) return reject(new ClientError(`${file} ${args.join(" ")} did not finish (${signal}).`));
      resolve({ code: code ?? 1, stdout: Buffer.concat(stdout).toString("utf8"), stderr: Buffer.concat(stderr).toString("utf8") });
    });
  });
}

function run(platform: NodeJS.Platform, file: string, args: readonly string[]): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = start(platform, file, args, { stdio: ["ignore", "inherit", "inherit"] });
    child.on("error", (error) => reject(couldNotStart(file, error)));
    child.on("exit", (code) => resolve(code ?? 1));
  });
}

function launch(platform: NodeJS.Platform, file: string, args: readonly string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = start(platform, file, args, { stdio: "ignore", detached: true });
    child.on("error", (error) => reject(couldNotStart(file, error)));
    child.on("spawn", () => {
      child.unref();
      resolve();
    });
  });
}

export function nodeRunner(platform: NodeJS.Platform): EditorRunner {
  return {
    capture: (file, args) => capture(platform, file, args),
    run: (file, args) => run(platform, file, args),
    launch: (file, args) => launch(platform, file, args),
  };
}
