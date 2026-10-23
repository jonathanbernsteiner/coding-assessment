/** The body was larger than the route accepts. */
export class BodyTooLargeError extends Error {
  name = "BodyTooLargeError";
}

/**
 * Reads a request body but stops as soon as it passes `maxBytes`, so a client that
 * leaves out Content-Length cannot make the server buffer an unbounded upload.
 */
export async function readBodyWithLimit(request: Request, maxBytes: number): Promise<Buffer> {
  if (Number(request.headers.get("content-length") ?? 0) > maxBytes) throw new BodyTooLargeError();
  if (request.body === null) return Buffer.alloc(0);
  const parts: Uint8Array[] = [];
  let total = 0;
  for await (const part of request.body) {
    total += part.byteLength;
    if (total > maxBytes) throw new BodyTooLargeError();
    parts.push(part);
  }
  return Buffer.concat(parts);
}
