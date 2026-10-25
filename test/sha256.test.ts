/** lib/review/sha256.ts must agree with node:crypto for every input the app hashes. */
import { createHash, randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { sha256Hex } from "../lib/review/sha256.ts";

const nodeSha256 = (text: string) => createHash("sha256").update(text).digest("hex");

describe("sha256Hex", () => {
  it("matches the known vectors", () => {
    expect(sha256Hex("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  it("matches node:crypto on texts of every length around the block boundaries, with non-ASCII too", () => {
    for (let length = 0; length <= 200; length += 1) {
      const text = randomBytes(length).toString("base64").slice(0, length);
      expect(sha256Hex(text)).toBe(nodeSha256(text));
    }
    const unicode = "review:ÄÖÜ 日本語 🚀 " + "x".repeat(55);
    expect(sha256Hex(unicode)).toBe(nodeSha256(unicode));
    expect(sha256Hex(JSON.stringify({ submittedAt: "2026-10-23T16:00:00.000Z", walkthrough: null }))).toBe(nodeSha256(JSON.stringify({ submittedAt: "2026-10-23T16:00:00.000Z", walkthrough: null })));
  });
});
