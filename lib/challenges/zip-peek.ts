/**
 * A look into a zip without unpacking it, for the browser: the top folder the entries share, so the
 * New challenge form can suggest it as the title before the server sees the file. Reads the central
 * directory at the end of the file; null when the zip is odd or has no single top folder.
 */
const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const EOCD_MIN_BYTES = 22;
/** The end record plus the longest comment it may carry. */
const EOCD_SEARCH_BYTES = EOCD_MIN_BYTES + 0xffff;
const CENTRAL_HEADER_BYTES = 46;

function entryNames(buffer: ArrayBuffer): readonly string[] | null {
  const view = new DataView(buffer);
  const start = Math.max(0, buffer.byteLength - EOCD_SEARCH_BYTES);
  const eocd = (() => {
    for (let at = buffer.byteLength - EOCD_MIN_BYTES; at >= start; at -= 1) if (view.getUint32(at, true) === EOCD_SIGNATURE) return at;
    return null;
  })();
  if (eocd === null) return null;
  const count = view.getUint16(eocd + 10, true);
  const offset = view.getUint32(eocd + 16, true);
  const decoder = new TextDecoder();
  const names: string[] = [];
  let at = offset;
  for (let index = 0; index < count; index += 1) {
    if (at + CENTRAL_HEADER_BYTES > buffer.byteLength || view.getUint32(at, true) !== CENTRAL_SIGNATURE) return null;
    const nameLength = view.getUint16(at + 28, true);
    const extraLength = view.getUint16(at + 30, true);
    const commentLength = view.getUint16(at + 32, true);
    names.push(decoder.decode(new Uint8Array(buffer, at + CENTRAL_HEADER_BYTES, nameLength)));
    at += CENTRAL_HEADER_BYTES + nameLength + extraLength + commentLength;
  }
  return names;
}

/** "my-challenge" when every entry sits under that one folder; null when the files are at the root or the zip cannot be read. */
export function topFolderOf(buffer: ArrayBuffer): string | null {
  const names = entryNames(buffer);
  if (names === null || names.length === 0) return null;
  const folders = new Set(names.map((name) => name.replaceAll("\\", "/").split("/")[0] ?? ""));
  const [folder] = folders;
  if (folders.size !== 1 || folder === undefined || folder === "" || names.every((name) => !name.includes("/"))) return null;
  return folder;
}

/** "My take home" from "my_take-home" or "My take home.zip": the suggested title of an upload (lib/services/challenge-upload.ts titleOf, browser side). */
export function suggestedTitle(folderName: string | null, fileName: string): string {
  const raw = folderName ?? fileName.replace(/\.zip$/i, "");
  const words = raw.replace(/[-_]+/g, " ").trim();
  return words === "" ? "" : words.charAt(0).toUpperCase() + words.slice(1);
}
