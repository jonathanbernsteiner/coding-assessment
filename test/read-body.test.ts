import { describe, expect, it } from "vitest";
import { BodyTooLargeError, readBodyWithLimit } from "../lib/server/read-body.ts";

/** A streamed body without Content-Length, like a chunked upload. */
function streamed(parts: readonly string[]): Request {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      parts.forEach((part) => controller.enqueue(new TextEncoder().encode(part)));
      controller.close();
    },
  });
  return new Request("http://localhost/upload", { method: "POST", body, duplex: "half" } as RequestInit);
}

describe("readBodyWithLimit", () => {
  it("reads a body within the limit", async () => {
    expect((await readBodyWithLimit(streamed(["ab", "cd"]), 4)).toString()).toBe("abcd");
  });

  it("stops a streamed body as soon as it passes the limit", async () => {
    await expect(readBodyWithLimit(streamed(["ab", "cd", "e"]), 4)).rejects.toBeInstanceOf(BodyTooLargeError);
  });

  it("refuses a declared length over the limit before reading", async () => {
    const request = new Request("http://localhost/upload", { method: "POST", body: "abcdef", headers: { "content-length": "6" } });
    await expect(readBodyWithLimit(request, 4)).rejects.toBeInstanceOf(BodyTooLargeError);
  });
});
