/**
 * Download zip: the starter as uploaded for an
 * uploaded assessment, or the repo folder challenges/<id>/starter zipped for a registered one.
 */
import type { ArtifactStore } from "../storage/artifact-store.ts";
import type { Challenge } from "./schema.ts";
import { readStarterFolder } from "./starter-source.ts";
import { storedZip } from "./zip-writer.ts";

/** "library-loans-starter.zip" */
export const starterZipName = (challengeId: string) => `${challengeId}-starter.zip`;

/** The zip's bytes. Throws, naming the assessment, when its archive is missing from the store. */
export async function starterZipOf(challenge: Pick<Challenge, "id" | "starterArchive">, artifacts: Pick<ArtifactStore, "getStarter">): Promise<Buffer> {
  if (challenge.starterArchive === null) {
    const files = await readStarterFolder(challenge.id);
    return storedZip(files.map((file) => ({ name: `${challenge.id}/${file.path}`, content: file.content, mode: file.mode })));
  }
  const archive = await artifacts.getStarter(challenge.id);
  if (archive === null) throw new Error(`The starter archive of challenge ${challenge.id} (${challenge.starterArchive.key}) is missing from the artifact store`);
  return archive;
}
