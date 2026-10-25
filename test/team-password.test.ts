import { describe, expect, it } from "vitest";
import { DEFAULT_SCRYPT_PARAMS, dummyHash, hashPassword, verifyPassword } from "../lib/team/password.ts";
import { FAST_SCRYPT } from "./team-helpers.ts";

/** Two 128 MiB hashes: well under a second alone, longer while the whole suite runs in parallel. */
const REAL_SCRYPT_TIMEOUT_MS = 30_000;

describe("password hashing", () => {
  it("stores scrypt with its cost and a fresh salt, never the password", async () => {
    const first = await hashPassword("a long enough passphrase", FAST_SCRYPT);
    const second = await hashPassword("a long enough passphrase", FAST_SCRYPT);
    expect(first).toMatch(/^scrypt\$1024\$8\$1\$[A-Za-z0-9_-]{22}\$[A-Za-z0-9_-]{43}$/);
    expect(first).not.toBe(second);
    expect(first).not.toContain("passphrase");
  });

  it("checks the password exactly, Unicode forms alike", async () => {
    const stored = await hashPassword("Café au lait, bitte", FAST_SCRYPT);
    expect(await verifyPassword("Café au lait, bitte", stored)).toBe(true);
    expect(await verifyPassword("Café au lait, bitte", stored)).toBe(true);
    expect(await verifyPassword("café au lait, bitte", stored)).toBe(false);
    expect(await verifyPassword("", stored)).toBe(false);
  });

  it("refuses a stored hash that is not ours instead of calling it a wrong password", async () => {
    await expect(verifyPassword("x", "plain text")).rejects.toThrow("not in the scrypt format");
    await expect(verifyPassword("x", "scrypt$1000$8$1$c2FsdA$a2V5")).rejects.toThrow("not in the scrypt format");
    await expect(verifyPassword("x", `scrypt$${2 ** 24}$8$1$c2FsdA$a2V5`)).rejects.toThrow("not in the scrypt format");
  });

  it("uses OWASP's scrypt cost by default", async () => {
    expect(DEFAULT_SCRYPT_PARAMS).toEqual({ cost: 2 ** 17, blockSize: 8, parallelization: 1 });
    const stored = await hashPassword("the real cost, once", DEFAULT_SCRYPT_PARAMS);
    expect(stored.startsWith("scrypt$131072$8$1$")).toBe(true);
    expect(await verifyPassword("the real cost, once", stored)).toBe(true);
  }, REAL_SCRYPT_TIMEOUT_MS);

  it("keeps one dummy hash per cost for unknown emails", async () => {
    const dummy = await dummyHash(FAST_SCRYPT);
    expect(await dummyHash(FAST_SCRYPT)).toBe(dummy);
    expect(await verifyPassword("anything", dummy)).toBe(false);
  });
});
