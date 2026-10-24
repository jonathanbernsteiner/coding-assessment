import type { Sandbox } from "@vercel/sandbox";
import { notesPathOf } from "./config.ts";
import { errorMessage } from "./run-script.ts";
import { getSandbox } from "./sandbox.ts";

/** Returns NOTES.md from the challenge repo's root in an open sandbox, or null when the candidate has not written one. */
export async function readNotesFrom(sandbox: Sandbox, challengeId: string): Promise<string | null> {
  const path = notesPathOf(challengeId);
  const buffer = await sandbox.readFileToBuffer({ path }).catch((error: unknown) => {
    throw new Error(`Could not read ${path} in sandbox ${sandbox.name}: ${errorMessage(error)}`, {
      cause: error,
    });
  });
  return buffer === null ? null : buffer.toString("utf8");
}

/** Returns NOTES.md from the repo root, or null when the candidate has not written one. */
export async function readNotes(sandboxId: string, challengeId: string): Promise<string | null> {
  return readNotesFrom(await getSandbox(sandboxId), challengeId);
}
