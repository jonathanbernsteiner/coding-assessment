import { archiveEntries } from "./archive.ts";

export { UnreadableArchiveError } from "./archive.ts";

/** Bigger files are listed but not shown: the viewer is for reading code, not lock files of megabytes. */
export const MAX_VIEW_FILE_BYTES = 512 * 1024;
/** How far into a file we look for a NUL byte to call it binary. */
const BINARY_SNIFF_BYTES = 8_000;
/** Folders nobody presents from: git internals and rebuildable environments. */
const HIDDEN_SEGMENTS: ReadonlySet<string> = new Set([".git", ".venv", "node_modules", "__pycache__", ".pytest_cache"]);

export interface SubmittedFile {
  /** Path inside the repo, without the repo folder: "loans/desk.py". */
  readonly path: string;
  readonly bytes: number;
  /** Null for binary or oversized files, which the viewer lists without content. */
  readonly content: string | null;
}

const isBinary = (content: Buffer) => content.subarray(0, BINARY_SNIFF_BYTES).includes(0);

/** "library-loans/app/main.py" -> "app/main.py"; the tarball holds one top folder. */
function repoPath(tarPath: string): string {
  return tarPath.split("/").slice(1).join("/");
}

function isShown(path: string): boolean {
  return path !== "" && !path.split("/").some((segment) => HIDDEN_SEGMENTS.has(segment));
}

/** The text of a file the viewers show; null for binary or oversized files. */
export function viewable(content: Buffer): string | null {
  return content.byteLength > MAX_VIEW_FILE_BYTES || isBinary(content) ? null : content.toString("utf8");
}

/**
 * The candidate's submitted repo as the record page shows it, sorted by path. Opens a gzip tar
 * (also gzipped twice), a plain tar or a zip; throws UnreadableArchiveError for anything else.
 */
export function submittedFiles(tarball: Buffer): SubmittedFile[] {
  return archiveEntries(tarball)
    .filter((entry) => entry.type === "file")
    .map((entry) => ({ path: repoPath(entry.path), content: entry.content }))
    .filter((entry) => isShown(entry.path))
    .map((entry) => ({ path: entry.path, bytes: entry.content.byteLength, content: viewable(entry.content) }))
    .sort((a, b) => a.path.localeCompare(b.path));
}
