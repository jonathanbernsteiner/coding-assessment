/** The starter code of a challenge as the Overview tab lists it. Server only (reads challenges/<id>/starter). */
import { type SubmittedFile, viewable } from "../submission/files.ts";
import { repoDirOf } from "../../workspace/config.ts";
import { readStarterFiles } from "../../workspace/repo.ts";

/**
 * Every file the candidate's repo starts with, by its path in the repo ("app/main.py"), sorted.
 * The same files the sandbox gets. Throws, naming the folder, when it cannot be read.
 */
export async function starterFilesOf(challengeId: string): Promise<readonly SubmittedFile[]> {
  const prefix = `${repoDirOf(challengeId)}/`;
  const files = await readStarterFiles(challengeId);
  return files
    .map((file) => ({ path: file.path.slice(prefix.length), bytes: file.content.byteLength, content: viewable(file.content) }))
    .toSorted((a, b) => a.path.localeCompare(b.path));
}
