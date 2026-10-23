/**
 * A minimal reader for the uncompressed tar archives our workspaces pack (GNU tar, plain
 * files and folders). Understands GNU long names ("L" entries) and pax "path" records,
 * so deep paths survive; links and other special entries are listed as "other".
 */
const BLOCK_BYTES = 512;
const NAME = { start: 0, end: 100 } as const;
const SIZE = { start: 124, end: 136 } as const;
const TYPE_FLAG_AT = 156;
const MAGIC = { start: 257, end: 263 } as const;
const PREFIX = { start: 345, end: 500 } as const;
/** The magic field read up to its NUL: POSIX writes "ustar\0", GNU "ustar  \0" (no NUL in the field). */
const POSIX_MAGIC = "ustar";
const OCTAL = 8;

export type TarEntryType = "file" | "directory" | "other";

export interface TarEntry {
  readonly path: string;
  readonly type: TarEntryType;
  readonly content: Buffer;
}

function text(block: Buffer, field: { readonly start: number; readonly end: number }): string {
  const raw = block.subarray(field.start, field.end);
  const nul = raw.indexOf(0);
  return raw.subarray(0, nul === -1 ? raw.length : nul).toString("utf8");
}

function entrySize(header: Buffer): number {
  const size = Number.parseInt(text(header, SIZE).trim() || "0", OCTAL);
  if (!Number.isSafeInteger(size) || size < 0) throw new Error("Tar entry has an unreadable size");
  return size;
}

/** POSIX ustar splits long paths into prefix and name; GNU tar uses that space for other fields. */
function headerPath(header: Buffer): string {
  const name = text(header, NAME);
  if (text(header, MAGIC) !== POSIX_MAGIC) return name;
  const prefix = text(header, PREFIX);
  return prefix === "" ? name : `${prefix}/${name}`;
}

/** pax records look like "30 path=some/long/name\n"; only the path matters here. */
function paxPath(content: Buffer): string | null {
  const match = /(?:^|\n)\d+ path=([^\n]*)\n/.exec(content.toString("utf8"));
  return match?.[1] ?? null;
}

function typeOf(flag: string): TarEntryType {
  if (flag === "0" || flag === "\0" || flag === "") return "file";
  if (flag === "5") return "directory";
  return "other";
}

const isEndBlock = (block: Buffer) => block.every((byte) => byte === 0);

/** Lists every entry of an uncompressed tar archive. Throws on a cut off archive. */
export function readTar(archive: Buffer): TarEntry[] {
  const entries: TarEntry[] = [];
  let offset = 0;
  let pendingPath: string | null = null;
  while (offset + BLOCK_BYTES <= archive.length) {
    const header = archive.subarray(offset, offset + BLOCK_BYTES);
    if (isEndBlock(header)) return entries;
    const size = entrySize(header);
    const contentStart = offset + BLOCK_BYTES;
    if (contentStart + size > archive.length) throw new Error("Tar archive is cut off");
    const content = archive.subarray(contentStart, contentStart + size);
    const flag = String.fromCharCode(header[TYPE_FLAG_AT] ?? 0);
    offset = contentStart + Math.ceil(size / BLOCK_BYTES) * BLOCK_BYTES;

    if (flag === "L") pendingPath = text(content, { start: 0, end: content.length });
    else if (flag === "x") pendingPath = paxPath(content) ?? pendingPath;
    else if (flag !== "g") {
      entries.push({ path: pendingPath ?? headerPath(header), type: typeOf(flag), content });
      pendingPath = null;
    }
  }
  // Without end blocks the last entry must end exactly at the end of the data.
  if (offset !== archive.length) throw new Error("Tar archive is cut off");
  return entries;
}
