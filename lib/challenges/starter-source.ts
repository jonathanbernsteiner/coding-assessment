/**
 * Where a challenge's starter files come from: the repo folder challenges/<id>/starter for the
 * registered seeds (Library Loans), the uploaded zip in the artifact store for the others. The
 * workspace boot, the snapshot job and the Overview tab all read through this seam.
 */
import { readdir, readFile, stat } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import type { ArtifactStore } from "../storage/artifact-store.ts";
import { COPY_SKIP_NAMES, starterDirOf } from "../../workspace/config.ts";
import { errorMessage } from "../../workspace/run-script.ts";
import type { Challenge } from "./schema.ts";
import { checkStarterZip, type StarterFile } from "./starter-zip.ts";

export type { StarterFile };

export interface StarterSource {
  /** Every starter file by its path in the repo ("app/main.py"). Throws, naming the source, when it cannot be read. */
  read(challenge: Pick<Challenge, "id" | "starterArchive">): Promise<readonly StarterFile[]>;
}

const FILE_MODE_BITS = 0o777;

function isSkipped(relativePath: string): boolean {
  return relativePath.split(sep).some((segment) => COPY_SKIP_NAMES.has(segment));
}

/** challenges/<id>/starter on disk: the seed of a registered challenge. */
export async function readStarterFolder(challengeId: string): Promise<readonly StarterFile[]> {
  const starterDir = starterDirOf(challengeId);
  const entries = await readdir(starterDir, { recursive: true, withFileTypes: true }).catch((error: unknown) => {
    throw new Error(`Could not read starter folder ${starterDir}: ${errorMessage(error)}`, { cause: error });
  });
  const paths = entries
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((absolutePath) => !isSkipped(relative(starterDir, absolutePath)));
  if (paths.length === 0) throw new Error(`Starter folder ${starterDir} has no files`);
  return Promise.all(
    paths.map(async (absolutePath) => ({
      path: relative(starterDir, absolutePath).split(sep).join("/"),
      content: await readFile(absolutePath),
      mode: (await stat(absolutePath)).mode & FILE_MODE_BITS,
    })),
  );
}

/** The seeds alone: scripts and tests that never see an uploaded challenge. */
export const DISK_STARTER_SOURCE: StarterSource = {
  read: (challenge) => readStarterFolder(challenge.id),
};

/** Uploaded challenges read their zip from the artifact store; the registered ones their folder. */
export function createStarterSource(artifacts: Pick<ArtifactStore, "getStarter">): StarterSource {
  return {
    async read(challenge) {
      if (challenge.starterArchive === null) return readStarterFolder(challenge.id);
      const archive = await artifacts.getStarter(challenge.id);
      if (archive === null) throw new Error(`The starter archive of challenge ${challenge.id} (${challenge.starterArchive.key}) is missing from the artifact store`);
      return checkStarterZip(archive).files;
    },
  };
}
