/**
 * What an uploaded challenge zip must look like, and the starter files inside it. The same check
 * runs at upload and every time the archive is read back, so a stored archive always unpacks.
 */
import { randomInt } from "node:crypto";
import { CHALLENGE_ID_PATTERN } from "./schema.ts";
import { MAX_STARTER_ZIP_BYTES } from "./starter-limits.ts";
import { readZipEntries, type ZipEntry, ZipError } from "./zip.ts";

export { MAX_STARTER_ZIP_BYTES };
export const README_NAME = "README.md";
/** Folders and files a zip made on a laptop carries that must never land in a candidate's repo. */
const SKIPPED_NAMES: ReadonlySet<string> = new Set(["__MACOSX", ".DS_Store", ".git", ".venv", "node_modules", "__pycache__", ".pytest_cache"]);
const MAX_ID_LENGTH = 40;
const SUFFIX_LENGTH = 5;

export const STARTER_ZIP_MESSAGES = {
  notZip: "Upload a .zip file.",
  tooBig: "The zip is over 50 MB. Zip a smaller folder.",
  empty: "The zip holds no files.",
  noReadme: `The zip needs a ${README_NAME} at its root or one folder deep.`,
  symlink: (name: string) => `${name} is a symbolic link. Zip the real files.`,
  absolute: (name: string) => `${name} is an absolute path. Zip a folder, not the whole disk.`,
  outside: (name: string) => `${name} points outside the folder.`,
} as const;

export class StarterZipError extends Error {
  name = "StarterZipError";
}

export interface StarterFile {
  /** The path inside the repo, forward slashes, no leading slash ("app/main.py"). */
  readonly path: string;
  readonly content: Buffer;
  /** Unix permission bits. */
  readonly mode: number;
}

export interface CheckedStarterZip {
  /** The folder prefix every path loses: "" when README.md sits at the root, "my-challenge/" when one folder deep. */
  readonly root: string;
  /** What the challenge is called: the top folder, or the zip's file name without ".zip". */
  readonly folderName: string | null;
  readonly files: readonly StarterFile[];
}

const segmentsOf = (name: string) => name.split("/");
const isSkipped = (name: string) => segmentsOf(name).some((segment) => SKIPPED_NAMES.has(segment));
const isAbsolute = (name: string) => name.startsWith("/") || /^[a-zA-Z]:/.test(name);
const leavesFolder = (name: string) => segmentsOf(name).some((segment) => segment === "" || segment === "." || segment === "..");

function checkEntry(entry: ZipEntry): void {
  const name = entry.name.replaceAll("\\", "/");
  if (entry.isSymlink) throw new StarterZipError(STARTER_ZIP_MESSAGES.symlink(name));
  if (isAbsolute(name)) throw new StarterZipError(STARTER_ZIP_MESSAGES.absolute(name));
  if (leavesFolder(name.replace(/\/$/, ""))) throw new StarterZipError(STARTER_ZIP_MESSAGES.outside(name));
}

/** "" when README.md is at the root, the one top folder when it sits in it, else null. */
export function rootOf(names: readonly string[]): string | null {
  if (names.includes(README_NAME)) return "";
  const folders = new Set(names.map((name) => segmentsOf(name)[0] ?? ""));
  const [folder] = folders;
  if (folders.size !== 1 || folder === undefined || folder === "") return null;
  return names.includes(`${folder}/${README_NAME}`) ? `${folder}/` : null;
}

/**
 * Reads the zip, refuses what the rules refuse (size, symlinks, absolute paths, paths that leave
 * the folder, no README.md at the root or one folder deep) and returns the files with the top
 * folder stripped. Throws a StarterZipError with the message for the uploader.
 */
export function checkStarterZip(buffer: Buffer): CheckedStarterZip {
  if (buffer.length > MAX_STARTER_ZIP_BYTES) throw new StarterZipError(STARTER_ZIP_MESSAGES.tooBig);
  const entries = (() => {
    try {
      return readZipEntries(buffer);
    } catch (error: unknown) {
      if (error instanceof ZipError) throw new StarterZipError(error.message === "This is not a zip file." ? STARTER_ZIP_MESSAGES.notZip : error.message);
      throw error;
    }
  })();
  entries.forEach(checkEntry);
  const files = entries.filter((entry) => !entry.isDirectory && !isSkipped(entry.name.replaceAll("\\", "/")));
  if (files.length === 0) throw new StarterZipError(STARTER_ZIP_MESSAGES.empty);
  const names = files.map((entry) => entry.name.replaceAll("\\", "/"));
  const root = rootOf(names);
  if (root === null) throw new StarterZipError(STARTER_ZIP_MESSAGES.noReadme);
  return {
    root,
    folderName: root === "" ? null : root.slice(0, -1),
    files: files.map((entry, index) => ({ path: (names[index] ?? "").slice(root.length), content: entry.read(), mode: entry.mode })),
  };
}

/** "My Challenge (v2).zip" → "my-challenge-v2": lower case letters, digits and single dashes, starting with a letter, at most 40 characters. */
export function slugOf(name: string): string {
  const base = name
    .replace(/\.zip$/i, "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_ID_LENGTH - SUFFIX_LENGTH)
    .replace(/-+$/g, "");
  if (base === "") return "challenge";
  const slug = /^[a-z]/.test(base) ? base : `c-${base}`;
  return CHALLENGE_ID_PATTERN.test(slug) ? slug : "challenge";
}

/** The slug itself when free, else the slug with a short random suffix ("library-loans-k3f9"). */
export function freeIdFor(slug: string, isTaken: (id: string) => boolean, random: () => string = randomSuffix): string {
  if (!isTaken(slug)) return slug;
  const withSuffix = `${slug}-${random()}`;
  return isTaken(withSuffix) ? freeIdFor(slug, isTaken, random) : withSuffix;
}

const SUFFIX_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
function randomSuffix(): string {
  return Array.from({ length: SUFFIX_LENGTH - 1 }, () => SUFFIX_ALPHABET[randomInt(SUFFIX_ALPHABET.length)]).join("");
}
