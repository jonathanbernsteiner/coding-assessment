/**
 * Reads a file out of a sandbox as a stream and stops at a byte limit: the candidate owns the workspace and can grow any file, also after a pack script ran, so
 * the server never holds more of one than the limit.
 */
import type { Sandbox } from "@vercel/sandbox";

export interface CappedRead {
  /** The file's first bytes, at most the limit. */
  readonly bytes: Buffer;
  /** True when the file was longer and the read stopped at the limit. */
  readonly isCut: boolean;
}

/** The file larger than the limit where a cut copy is of no use (an archive). */
export class FileTooLargeError extends Error {
  name = "FileTooLargeError";
}

const asBuffer = (chunk: unknown): Buffer => (Buffer.isBuffer(chunk) ? chunk : typeof chunk === "string" ? Buffer.from(chunk, "utf8") : Buffer.from(chunk as Uint8Array));

/** The file's first `maxBytes` bytes; null when the file does not exist. Stops the download at the limit. */
export async function readFileCapped(sandbox: Pick<Sandbox, "readFile">, path: string, maxBytes: number): Promise<CappedRead | null> {
  const controller = new AbortController();
  const stream = await sandbox.readFile({ path }, { signal: controller.signal });
  if (stream === null) return null;
  const chunks: Buffer[] = [];
  let total = 0;
  try {
    for await (const chunk of stream) {
      const buffer = asBuffer(chunk);
      if (total + buffer.length > maxBytes) {
        chunks.push(buffer.subarray(0, maxBytes - total));
        return { bytes: Buffer.concat(chunks, maxBytes), isCut: true };
      }
      chunks.push(buffer);
      total += buffer.length;
    }
    return { bytes: Buffer.concat(chunks, total), isCut: false };
  } finally {
    // Leaving the loop early ends the stream; the abort also ends the request behind it.
    controller.abort();
  }
}

/** The whole file, or FileTooLargeError when it is larger than `maxBytes`; null when it does not exist. */
export async function readWholeFileCapped(sandbox: Pick<Sandbox, "readFile">, path: string, maxBytes: number): Promise<Buffer | null> {
  const read = await readFileCapped(sandbox, path, maxBytes);
  if (read === null) return null;
  if (read.isCut) throw new FileTooLargeError(`${path} is larger than ${maxBytes} bytes; it was not read`);
  return read.bytes;
}
