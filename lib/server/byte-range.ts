import type { ByteRange } from "../storage/media-store.ts";

const SINGLE_RANGE = /^bytes=(\d*)-(\d*)$/;

/**
 * The byte range a video player asks for. Null means "send the whole file" (no header, or one
 * we do not understand, which HTTP allows us to ignore); "unsatisfiable" starts past the end.
 */
export function parseRange(header: string | null, size: number): ByteRange | "unsatisfiable" | null {
  if (header === null) return null;
  const match = SINGLE_RANGE.exec(header.trim());
  if (match === null) return null;
  const [, rawStart = "", rawEnd = ""] = match;
  if (rawStart === "" && rawEnd === "") return null;
  if (rawStart === "") {
    const suffix = Number(rawEnd);
    if (suffix === 0 || size === 0) return "unsatisfiable";
    return { start: Math.max(0, size - suffix), end: size - 1 };
  }
  const start = Number(rawStart);
  if (start >= size) return "unsatisfiable";
  const end = rawEnd === "" ? size - 1 : Math.min(Number(rawEnd), size - 1);
  return end < start ? null : { start, end };
}
