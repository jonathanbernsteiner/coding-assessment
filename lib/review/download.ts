/**
 * "Download submission" on the review's Code tab: the submitted repo as one zip,
 * working tree and git history as the sandbox packed them, so a reviewer can run it locally. Pure apart
 * from node:zlib.
 */
import { storedZip } from "../challenges/zip-writer.ts";
import { archiveEntries } from "../submission/archive.ts";

/** NUL and the other control characters: no file name needs them, some unzip tools stop at them. */
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/gu;
const DRIVE_LETTER = /^[A-Za-z]:/u;

/**
 * A tar entry's name as a path that stays inside the folder the reviewer unzips to: backslashes read as folders, no leading slash or drive letter, no control
 * characters, no "." segments. Null for a name that climbs out (a ".." segment) or holds nothing:
 * only a crafted archive has those, and that entry is left out.
 */
export function safeZipPath(name: string): string | null {
  const segments = name.replace(CONTROL_CHARACTERS, "").replaceAll("\\", "/").replace(DRIVE_LETTER, "").split("/");
  if (segments.includes("..")) return null;
  const kept = segments.filter((segment) => segment !== "" && segment !== ".");
  return kept.length === 0 ? null : kept.join("/");
}

/** Every file of the stored archive (a gzip tar, or what archiveEntries opens) as a zip, names made safe. Throws UnreadableArchiveError for anything else. */
export function submissionZip(tarball: Buffer): Buffer {
  const files = archiveEntries(tarball)
    .filter((entry) => entry.type === "file")
    .flatMap((entry) => {
      const name = safeZipPath(entry.path);
      return name === null ? [] : [{ name, content: entry.content }];
    });
  return storedZip(files);
}

const UNSAFE = /[^a-z0-9]+/gu;

/** "ada-lovelace-submission.zip": the name as plain ASCII, so the header never needs quoting rules. */
export function downloadFileName(candidateName: string): string {
  const slug = candidateName.normalize("NFKD").toLowerCase().replace(UNSAFE, "-").replace(/^-+|-+$/gu, "");
  return `${slug === "" ? "candidate" : slug}-submission.zip`;
}
