import { NOTES_PATH } from "./config.ts";
import { errorMessage } from "./run-script.ts";
import { getSandbox } from "./sandbox.ts";

/** Returns NOTES.md from the repo root, or null when the candidate has not written one. */
export async function readNotes(sandboxId: string): Promise<string | null> {
  const sandbox = await getSandbox(sandboxId);
  const buffer = await sandbox.readFileToBuffer({ path: NOTES_PATH }).catch((error: unknown) => {
    throw new Error(`Could not read ${NOTES_PATH} in sandbox ${sandboxId}: ${errorMessage(error)}`, {
      cause: error,
    });
  });
  return buffer === null ? null : buffer.toString("utf8");
}
