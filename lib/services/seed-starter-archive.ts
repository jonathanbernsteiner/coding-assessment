/**
 * Gives a seed challenge (Library Loans: starter files in the repo folder challenges/<id>/starter) a starter
 * archive in the artifact store, like an uploaded challenge has. On Vercel the repo folder ships through
 * Turbopack's file trace, which drops dot folders (.github), so the image build, the Overview tab and a
 * boot without an image read an incomplete repo; read from the archive, they get every file. When the
 * folder changes, `replace` stores it again over the same key.
 */
import { checkStarterZip, type StarterFile } from "../challenges/starter-zip.ts";
import type { Challenge } from "../challenges/schema.ts";
import type { ChallengeCatalog } from "../challenges/store.ts";
import { storedZip } from "../challenges/zip-writer.ts";
import type { ArtifactStore } from "../storage/artifact-store.ts";

export interface SeedArchiveDeps {
  readonly challenges: Pick<ChallengeCatalog, "find" | "save">;
  readonly artifacts: Pick<ArtifactStore, "putStarter">;
  /** The repo folder's files, dot folders included (readStarterFolder on a machine with the repo). */
  readonly readFolder: (challengeId: string) => Promise<readonly StarterFile[]>;
  readonly now: () => Date;
}

export interface SeedArchiveOptions {
  /** Stores the folder again over an archive stored before; without it a second run is refused. */
  readonly replace?: boolean;
}

export interface SeedArchiveResult {
  readonly challengeId: string;
  readonly files: number;
  readonly bytes: number;
  readonly key: string;
}

class SeedArchiveError extends Error {}

/** The folder as a zip with README.md at its root; every path and mode kept. */
export function zipOfStarterFiles(files: readonly StarterFile[]): Buffer {
  const sorted = [...files].sort((left, right) => left.path.localeCompare(right.path));
  return storedZip(sorted.map((file) => ({ name: file.path, content: file.content, mode: file.mode })));
}

/** Stores the archive, points the challenge at it and queues a new workspace image. Throws with a sentence when anything does not add up. */
export async function archiveSeedStarter(deps: SeedArchiveDeps, challengeId: string, options: SeedArchiveOptions = {}): Promise<SeedArchiveResult> {
  const challenge = await deps.challenges.find(challengeId);
  if (challenge === null) throw new SeedArchiveError(`There is no challenge ${challengeId}.`);
  if (challenge.starterArchive !== null && options.replace !== true) {
    throw new SeedArchiveError(`Challenge ${challengeId} already reads its starter from ${challenge.starterArchive.key}; add --replace to store the folder again.`);
  }
  const files = await deps.readFolder(challengeId);
  const zip = zipOfStarterFiles(files);
  const checked = checkStarterZip(zip);
  if (checked.files.length !== files.length) {
    throw new SeedArchiveError(`The zip check kept ${checked.files.length} of ${files.length} files of ${challengeId}; nothing was stored.`);
  }
  const stored = await deps.artifacts.putStarter(challengeId, zip);
  const now = deps.now().toISOString();
  const next: Challenge = {
    ...challenge,
    starterArchive: { key: stored.key, bytes: stored.bytes, root: checked.root },
    snapshotState: "pending",
    snapshotAt: now,
    snapshotError: null,
    version: challenge.version + 1,
    updatedAt: now,
  };
  if (!(await deps.challenges.save(next, challenge.version))) throw new SeedArchiveError(`Challenge ${challengeId} changed meanwhile; run it again.`);
  return { challengeId, files: files.length, bytes: stored.bytes, key: stored.key };
}
