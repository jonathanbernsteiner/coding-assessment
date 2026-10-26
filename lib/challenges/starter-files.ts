/** The starter code of a challenge as the Overview tab lists it. Server only (reads the folder or the uploaded zip). */
import { createTtlCache } from "../capture/cache.ts";
import type { ArtifactStore } from "../storage/artifact-store.ts";
import { type SubmittedFile, viewable } from "../submission/files.ts";
import type { Challenge, StarterArchive } from "./schema.ts";
import { createStarterSource, DISK_STARTER_SOURCE, type StarterSource } from "./starter-source.ts";

/**
 * Every file the candidate's repo starts with, by its path in the repo ("app/main.py"), sorted.
 * The same files the sandbox gets. Throws, naming the source, when it cannot be read.
 */
export async function starterFilesOf(challenge: Pick<Challenge, "id" | "starterArchive">, starter: StarterSource = DISK_STARTER_SOURCE): Promise<readonly SubmittedFile[]> {
  const files = await starter.read(challenge);
  return files.map((file) => ({ path: file.path, bytes: file.content.byteLength, content: viewable(file.content) })).toSorted((a, b) => a.path.localeCompare(b.path));
}

/** How long one server instance keeps an uploaded starter's files: the Overview tab and every review of the assessment read the same zip. */
const STARTER_CACHE_MS = 10 * 60_000;
const MAX_CACHED_STARTERS = 4;
/** A bigger zip is read each time rather than kept in memory. */
const MAX_CACHED_ARCHIVE_BYTES = 8 * 1024 * 1024;
const uploadedStarters = createTtlCache<readonly SubmittedFile[]>(STARTER_CACHE_MS, MAX_CACHED_STARTERS);

/** Changes with every save of the record and with the stored zip, so a new upload or a re-created assessment never meets an old entry. */
const cacheKeyOf = (challenge: Pick<Challenge, "id" | "version" | "updatedAt">, archive: StarterArchive) => JSON.stringify([challenge.id, challenge.version, challenge.updatedAt, archive.key, archive.bytes, archive.root]);

/**
 * The admin pages' starter files (the Overview tab, the review's "Files touched"): an uploaded zip is
 * read from storage once per instance and record version (two round trips and the unzip saved on every
 * later page); the seeds' folder is read from disk as before. A failed read is not kept.
 */
export function storedStarterFilesOf(challenge: Pick<Challenge, "id" | "starterArchive" | "version" | "updatedAt">, artifacts: Pick<ArtifactStore, "getStarter">): Promise<readonly SubmittedFile[]> {
  const read = () => starterFilesOf(challenge, createStarterSource(artifacts));
  const archive = challenge.starterArchive;
  if (archive === null || archive.bytes > MAX_CACHED_ARCHIVE_BYTES) return read();
  return uploadedStarters.get(cacheKeyOf(challenge, archive), Date.now(), read);
}
