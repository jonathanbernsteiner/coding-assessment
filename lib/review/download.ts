import { storedZip } from "../challenges/zip-writer.ts";
import { archiveEntries } from "../submission/archive.ts";

/** Every file of the stored archive (a gzip tar, or what archiveEntries opens) as a zip. Throws UnreadableArchiveError for anything else. */
export function submissionZip(tarball: Buffer): Buffer {
  const files = archiveEntries(tarball)
    .filter((entry) => entry.type === "file")
    .map((entry) => ({ name: entry.path.replace(/^\.\//u, ""), content: entry.content }));
  return storedZip(files);
}

const UNSAFE = /[^a-z0-9]+/gu;

/** "ada-lovelace-submission.zip": the name as plain ASCII, so the header never needs quoting rules. */
export function downloadFileName(candidateName: string): string {
  const slug = candidateName.normalize("NFKD").toLowerCase().replace(UNSAFE, "-").replace(/^-+|-+$/gu, "");
  return `${slug === "" ? "candidate" : slug}-submission.zip`;
}
