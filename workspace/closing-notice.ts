import { getSandbox } from "./sandbox.ts";

/** A sandbox that does not answer within this long is stopped without the notice. */
const NOTICE_TIMEOUT_MS = 5_000;

const SCRIPT = `
for tty in /dev/pts/[0-9]*; do
  [ -c "$tty" ] || continue
  printf '\\r\\n\\r\\n%s\\r\\n\\r\\n' "$NOTICE" > "$tty" 2>/dev/null || true
done
`;

/**
 * Prints `notice` in every terminal open in the workspace (VS Code's or Cursor's integrated terminal
 * over SSH, an `--ide ssh` session, the browser editor's terminal), just before the sandbox stops, so
 * a desktop editor shows why its connection is about to drop instead of only a reconnect error.
 * Writes to the terminals' screens only, never to their input.
 */
export async function showClosingNotice(sandboxId: string, notice: string): Promise<void> {
  const sandbox = await getSandbox(sandboxId);
  const result = await sandbox.runCommand({
    cmd: "bash",
    args: ["-c", SCRIPT],
    sudo: true,
    env: { NOTICE: notice },
    signal: AbortSignal.timeout(NOTICE_TIMEOUT_MS),
  });
  if (result.exitCode !== 0) throw new Error(`Closing notice exited with code ${result.exitCode}: ${(await result.stderr()).trim()}`);
}
