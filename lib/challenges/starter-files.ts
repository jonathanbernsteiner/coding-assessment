/** The starter code of a challenge as the Overview tab lists it. Server only (reads the folder or the uploaded zip). */
import { type SubmittedFile, viewable } from "../submission/files.ts";
import type { Challenge } from "./schema.ts";
import { DISK_STARTER_SOURCE, type StarterSource } from "./starter-source.ts";

/**
 * Every file the candidate's repo starts with, by its path in the repo ("app/main.py"), sorted.
 * The same files the sandbox gets. Throws, naming the source, when it cannot be read.
 */
export async function starterFilesOf(challenge: Pick<Challenge, "id" | "starterArchive">, starter: StarterSource = DISK_STARTER_SOURCE): Promise<readonly SubmittedFile[]> {
  const files = await starter.read(challenge);
  return files.map((file) => ({ path: file.path, bytes: file.content.byteLength, content: viewable(file.content) })).toSorted((a, b) => a.path.localeCompare(b.path));
}
