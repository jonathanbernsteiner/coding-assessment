/**
 * Opens whatever a submission's "repo.tar.gz" turned out to hold: a gzip tar (what the sandbox
 * packs), the same gzipped twice, a plain tar, a zip; and names what it is when it is none of
 * these (an empty blob, a text or JSON body, unknown bytes), so the page can say so instead of
 * the reader crashing with zlib's "incorrect header check". Pure apart from node:zlib.
 */
import { gunzipSync } from "node:zlib";
import { readZipEntries } from "../challenges/zip.ts";
import { MAX_UNPACKED_ARCHIVE_BYTES } from "./limits.ts";
import { readTar, type TarEntry } from "./tar.ts";
import { ARCHIVE_TEXT } from "./texts.ts";

export type ArchiveShape = "gzip" | "tar" | "zip" | "empty" | "json" | "text" | "unknown";

/** The stored bytes are not an archive we can open; the message says what they are. */
export class UnreadableArchiveError extends Error {
  name = "UnreadableArchiveError";
}

const GZIP_MAGIC = Buffer.from([0x1f, 0x8b]);
const ZIP_MAGIC = Buffer.from("PK\u0003\u0004", "latin1");
const TAR_MAGIC_AT = 257;
const TAR_MAGIC = "ustar";
const TAR_BLOCK = 512;
const TAR_CHECKSUM = { start: 148, end: 156 } as const;
const OCTAL = 8;
const SPACE = 0x20;
/** gzip of gzip of gzip: beyond this nothing of ours ever wrote it. */
const MAX_GZIP_LAYERS = 3;
const TEXT_SAMPLE_BYTES = 24;
const PRINTABLE = /^[\t\n\r\x20-\x7e]*$/;

const startsWith = (buffer: Buffer, magic: Buffer) => buffer.length >= magic.length && buffer.subarray(0, magic.length).equals(magic);

/** A v7 tar has no magic; its header still carries a checksum of its own bytes (the checksum field read as spaces). */
function hasTarChecksum(buffer: Buffer): boolean {
  if (buffer.length < TAR_BLOCK) return false;
  const header = buffer.subarray(0, TAR_BLOCK);
  const stored = Number.parseInt(header.subarray(TAR_CHECKSUM.start, TAR_CHECKSUM.end).toString("ascii").replace(/[^0-7]/g, " ").trim() || "-1", OCTAL);
  if (!Number.isSafeInteger(stored) || stored < 0) return false;
  let sum = 0;
  header.forEach((byte, index) => {
    sum += index >= TAR_CHECKSUM.start && index < TAR_CHECKSUM.end ? SPACE : byte;
  });
  return sum === stored;
}

const isTar = (buffer: Buffer) => (buffer.length > TAR_MAGIC_AT + TAR_MAGIC.length && buffer.subarray(TAR_MAGIC_AT, TAR_MAGIC_AT + TAR_MAGIC.length).toString("ascii") === TAR_MAGIC) || hasTarChecksum(buffer);

function isJson(sample: string): boolean {
  const trimmed = sample.trimStart();
  return trimmed.startsWith("{") || trimmed.startsWith("[");
}

/** What the bytes are, by their first ones. */
export function archiveShape(buffer: Buffer): ArchiveShape {
  if (buffer.length === 0) return "empty";
  if (startsWith(buffer, GZIP_MAGIC)) return "gzip";
  if (startsWith(buffer, ZIP_MAGIC)) return "zip";
  if (isTar(buffer)) return "tar";
  const sample = buffer.subarray(0, TEXT_SAMPLE_BYTES).toString("utf8");
  if (!PRINTABLE.test(sample)) return "unknown";
  return isJson(sample) ? "json" : "text";
}

/** One line for the page and the log: "a text starting with 'fake tarball by…'", "an empty file", "a JSON document". */
export function describeArchive(buffer: Buffer): string {
  const shape = archiveShape(buffer);
  if (shape === "text") return ARCHIVE_TEXT.text(buffer.subarray(0, TEXT_SAMPLE_BYTES).toString("utf8").replace(/\s+/g, " ").trim());
  if (shape === "unknown") return ARCHIVE_TEXT.unknown([...buffer.subarray(0, 4)].map((byte) => byte.toString(16).padStart(2, "0")).join(" "));
  return ARCHIVE_TEXT.shapes[shape];
}

const MIB = 1024 * 1024;
const tooLarge = () => new UnreadableArchiveError(ARCHIVE_TEXT.tooLarge(MAX_UNPACKED_ARCHIVE_BYTES / MIB));
const isBufferTooLarge = (error: unknown) => error instanceof RangeError && (error as RangeError & { code?: string }).code === "ERR_BUFFER_TOO_LARGE";

/** One gzip layer, unpacked to MAX_UNPACKED_ARCHIVE_BYTES at most: a gzip bomb stops there. */
function gunzipCapped(layer: Buffer): Buffer {
  try {
    return gunzipSync(layer, { maxOutputLength: MAX_UNPACKED_ARCHIVE_BYTES });
  } catch (error: unknown) {
    if (isBufferTooLarge(error)) throw tooLarge();
    throw error;
  }
}

function zipEntries(buffer: Buffer): TarEntry[] {
  const entries = readZipEntries(buffer);
  // Each entry inflates to its declared size at most (lib/challenges/zip.ts), so the sum bounds the whole.
  if (entries.reduce((sum, entry) => sum + entry.bytes, 0) > MAX_UNPACKED_ARCHIVE_BYTES) throw tooLarge();
  return entries.map((entry) => ({
    path: entry.name,
    type: entry.isDirectory ? "directory" : entry.isSymlink ? "other" : "file",
    content: entry.isDirectory ? Buffer.alloc(0) : entry.read(),
  }));
}

/** Every entry of the archive, however it was packed. Throws UnreadableArchiveError when it is no archive at all, or unpacks to more than MAX_UNPACKED_ARCHIVE_BYTES. */
export function archiveEntries(buffer: Buffer): TarEntry[] {
  let layer = buffer;
  for (let layers = 0; layers < MAX_GZIP_LAYERS && archiveShape(layer) === "gzip"; layers += 1) {
    layer = gunzipCapped(layer);
  }
  const shape = archiveShape(layer);
  if (shape === "tar") return readTar(layer);
  if (shape === "zip") return zipEntries(layer);
  throw new UnreadableArchiveError(shape === "gzip" ? ARCHIVE_TEXT.tooManyLayers : describeArchive(layer));
}
