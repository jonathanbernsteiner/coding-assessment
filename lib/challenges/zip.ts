/**
 * Reads a zip archive from a Buffer: the central directory, then each entry's bytes (stored or
 * deflated). Enough for a challenge starter; zip64, encryption and other methods are refused by
 * name. Pure apart from node:zlib.
 */
import { inflateRawSync } from "node:zlib";

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
const EOCD_MIN_LENGTH = 22;
const CENTRAL_MIN_LENGTH = 46;
const LOCAL_MIN_LENGTH = 30;
/** The comment after the end record is at most this long, so the end record is found within it. */
const MAX_COMMENT_LENGTH = 0xffff;
const ZIP64_MARKER = 0xffffffff;
const METHOD_STORED = 0;
const METHOD_DEFLATE = 8;
const FLAG_ENCRYPTED = 0x1;
/** Unix mode bits in the high half of the external attributes: 0xA000 is a symbolic link, 0x4000 a directory. */
const UNIX_TYPE_MASK = 0xf000;
const UNIX_SYMLINK = 0xa000;
const UNIX_DIRECTORY = 0x4000;
const UNIX_PERMISSION_MASK = 0o777;
const DEFAULT_FILE_MODE = 0o644;

export class ZipError extends Error {
  name = "ZipError";
}

export interface ZipEntry {
  /** The name as stored, slashes as stored. */
  readonly name: string;
  readonly isDirectory: boolean;
  readonly isSymlink: boolean;
  /** Uncompressed size. */
  readonly bytes: number;
  /** Unix permission bits when the archive carries them, else 0o644. */
  readonly mode: number;
  readonly read: () => Buffer;
}

function findEndRecord(buffer: Buffer): number {
  const earliest = Math.max(0, buffer.length - EOCD_MIN_LENGTH - MAX_COMMENT_LENGTH);
  for (let at = buffer.length - EOCD_MIN_LENGTH; at >= earliest; at -= 1) {
    if (buffer.readUInt32LE(at) === EOCD_SIGNATURE) return at;
  }
  throw new ZipError("This is not a zip file.");
}

function modeOf(externalAttributes: number): number {
  const unix = externalAttributes >>> 16;
  return unix === 0 ? DEFAULT_FILE_MODE : unix & UNIX_PERMISSION_MASK;
}

function readData(buffer: Buffer, localOffset: number, method: number, compressedBytes: number, bytes: number): Buffer {
  if (localOffset + LOCAL_MIN_LENGTH > buffer.length || buffer.readUInt32LE(localOffset) !== LOCAL_SIGNATURE) throw new ZipError("The zip file is damaged.");
  const nameLength = buffer.readUInt16LE(localOffset + 26);
  const extraLength = buffer.readUInt16LE(localOffset + 28);
  const start = localOffset + LOCAL_MIN_LENGTH + nameLength + extraLength;
  if (start + compressedBytes > buffer.length) throw new ZipError("The zip file is damaged.");
  const raw = buffer.subarray(start, start + compressedBytes);
  if (method === METHOD_STORED) return Buffer.from(raw);
  // Never more than the size the entry declares: a zip bomb stops there.
  const inflated = (() => {
    try {
      return inflateRawSync(raw, { maxOutputLength: Math.max(bytes, 1) });
    } catch (error: unknown) {
      if (error instanceof RangeError) throw new ZipError("The zip file is damaged.");
      throw error;
    }
  })();
  if (inflated.length !== bytes) throw new ZipError("The zip file is damaged.");
  return inflated;
}

function entryAt(buffer: Buffer, at: number): { readonly entry: ZipEntry; readonly next: number } {
  if (at + CENTRAL_MIN_LENGTH > buffer.length || buffer.readUInt32LE(at) !== CENTRAL_SIGNATURE) throw new ZipError("The zip file is damaged.");
  const flags = buffer.readUInt16LE(at + 8);
  const method = buffer.readUInt16LE(at + 10);
  const compressedBytes = buffer.readUInt32LE(at + 20);
  const bytes = buffer.readUInt32LE(at + 24);
  const nameLength = buffer.readUInt16LE(at + 28);
  const extraLength = buffer.readUInt16LE(at + 30);
  const commentLength = buffer.readUInt16LE(at + 32);
  const externalAttributes = buffer.readUInt32LE(at + 38);
  const localOffset = buffer.readUInt32LE(at + 42);
  const name = buffer.toString("utf8", at + CENTRAL_MIN_LENGTH, at + CENTRAL_MIN_LENGTH + nameLength);
  if ((flags & FLAG_ENCRYPTED) !== 0) throw new ZipError(`${name} is encrypted. Upload a zip without a password.`);
  if (method !== METHOD_STORED && method !== METHOD_DEFLATE) throw new ZipError(`${name} uses a compression this upload cannot read. Zip it again with the standard settings.`);
  if (compressedBytes === ZIP64_MARKER || bytes === ZIP64_MARKER || localOffset === ZIP64_MARKER) throw new ZipError("Zip64 archives are not supported. Zip a smaller folder.");
  const unixType = (externalAttributes >>> 16) & UNIX_TYPE_MASK;
  const entry: ZipEntry = {
    name,
    isDirectory: name.endsWith("/") || unixType === UNIX_DIRECTORY,
    isSymlink: unixType === UNIX_SYMLINK,
    bytes,
    mode: modeOf(externalAttributes),
    read: () => readData(buffer, localOffset, method, compressedBytes, bytes),
  };
  return { entry, next: at + CENTRAL_MIN_LENGTH + nameLength + extraLength + commentLength };
}

/** Every entry of the archive, in central directory order. Throws a ZipError with a message for the uploader. */
export function readZipEntries(buffer: Buffer): readonly ZipEntry[] {
  if (buffer.length < EOCD_MIN_LENGTH) throw new ZipError("This is not a zip file.");
  const end = findEndRecord(buffer);
  const count = buffer.readUInt16LE(end + 10);
  const directoryOffset = buffer.readUInt32LE(end + 16);
  if (count === ZIP64_MARKER || directoryOffset === ZIP64_MARKER) throw new ZipError("Zip64 archives are not supported. Zip a smaller folder.");
  const entries: ZipEntry[] = [];
  let at = directoryOffset;
  for (let index = 0; index < count; index += 1) {
    const { entry, next } = entryAt(buffer, at);
    entries.push(entry);
    at = next;
  }
  return entries;
}
