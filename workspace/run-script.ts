import type { Sandbox } from "@vercel/sandbox";
import { ERROR_OUTPUT_CHARS } from "./config.ts";

export interface RunScriptOptions {
  readonly sudo?: boolean;
  readonly env?: Readonly<Record<string, string>>;
}

/**
 * Runs a bash script inside the sandbox (strict mode) and returns stdout.
 * Throws with the step name and the end of the output when it exits non-zero.
 */
export async function runScript(
  sandbox: Sandbox,
  step: string,
  script: string,
  options: RunScriptOptions = {},
): Promise<string> {
  const result = await sandbox
    .runCommand({
      cmd: "bash",
      args: ["-euo", "pipefail", "-c", script],
      sudo: options.sudo,
      env: options.env ? { ...options.env } : undefined,
    })
    .catch((error: unknown) => {
      throw new Error(`${step}: command could not run (${errorMessage(error)})`, { cause: error });
    });

  const stdout = await result.stdout();
  if (result.exitCode === 0) return stdout;

  const stderr = await result.stderr();
  const output = (stderr.trim() || stdout.trim()).slice(-ERROR_OUTPUT_CHARS);
  throw new Error(`${step}: exited with code ${result.exitCode}\n${output}`);
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
