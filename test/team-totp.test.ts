import { describe, expect, it } from "vitest";
import { qrMatrix, qrPath } from "../lib/team/qr.ts";
import { base32Decode, base32Encode, groupedKey, matchingStep, newTotpSecret, otpauthUri, stepAt, totpCode } from "../lib/team/totp.ts";

/** RFC 6238, appendix B: the SHA-1 key "12345678901234567890"; the 8-digit codes end in these 6 digits. */
const RFC_SECRET = base32Encode(Buffer.from("12345678901234567890"));
const RFC_VECTORS: readonly (readonly [number, string])[] = [
  [59, "287082"],
  [1_111_111_109, "081804"],
  [1_111_111_111, "050471"],
  [1_234_567_890, "005924"],
  [2_000_000_000, "279037"],
];
const at = (seconds: number) => new Date(seconds * 1000);

describe("TOTP (RFC 6238)", () => {
  it("makes the RFC's codes", () => {
    for (const [seconds, code] of RFC_VECTORS) expect(totpCode(RFC_SECRET, stepAt(at(seconds)))).toBe(code);
  });

  it("encodes base32 both ways and ignores spaces, dashes and case in a typed key", () => {
    const bytes = Buffer.from([0, 1, 2, 250, 251, 252, 253, 254, 255, 77]);
    expect(base32Decode(base32Encode(bytes))).toEqual(bytes);
    expect(base32Encode(Buffer.from("foobar"))).toBe("MZXW6YTBOI");
    expect(base32Decode("mzxw 6ytb-oi").toString()).toBe("foobar");
    expect(() => base32Decode("not base32!")).toThrow();
  });

  it("accepts the code of the step before and after, nothing further, and tells which step matched", () => {
    const now = at(1_234_567_890);
    const step = stepAt(now);
    expect(matchingStep(RFC_SECRET, totpCode(RFC_SECRET, step), now)).toBe(step);
    expect(matchingStep(RFC_SECRET, totpCode(RFC_SECRET, step - 1), now)).toBe(step - 1);
    expect(matchingStep(RFC_SECRET, totpCode(RFC_SECRET, step + 1), now)).toBe(step + 1);
    expect(matchingStep(RFC_SECRET, totpCode(RFC_SECRET, step - 2), now)).toBeNull();
    expect(matchingStep(RFC_SECRET, "12345", now)).toBeNull();
    expect(matchingStep(RFC_SECRET, "abcdef", now)).toBeNull();
    expect(matchingStep("", totpCode("", step), now)).toBeNull();
  });

  it("makes a fresh 160-bit key each time and an otpauth link apps read", () => {
    const secret = newTotpSecret();
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(newTotpSecret()).not.toBe(secret);
    expect(base32Decode(secret)).toHaveLength(20);
    const uri = new URL(otpauthUri({ issuer: "Coding Assessment reviews", account: "lena@example.org", secret }));
    expect(uri.protocol).toBe("otpauth:");
    expect(`${uri.host}${uri.pathname}`).toBe("totp/Coding%20Assessment%20reviews:lena%40example.org");
    expect(Object.fromEntries(uri.searchParams)).toEqual({ secret, issuer: "Coding Assessment reviews", algorithm: "SHA1", digits: "6", period: "30" });
    expect(groupedKey("ABCDEFGHIJ")).toBe("ABCD EFGH IJ");
  });
});

describe("QR code", () => {
  const finderAt = (matrix: ReturnType<typeof qrMatrix>, x: number, y: number) =>
    [0, 6].every((d) => matrix[y + d]?.slice(x, x + 7).every(Boolean)) && matrix[y + 3]?.slice(x + 2, x + 5).every(Boolean) && matrix[y + 1]?.[x + 1] === false;

  it("picks the smallest version and draws the three finder patterns and the timing lines", () => {
    expect(qrMatrix("hello")).toHaveLength(21);
    const uri = otpauthUri({ issuer: "Coding Assessment reviews", account: "support@example.org", secret: "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP" });
    const matrix = qrMatrix(uri);
    expect(matrix).toHaveLength(53);
    expect(matrix.every((row) => row.length === 53)).toBe(true);
    expect(finderAt(matrix, 0, 0) && finderAt(matrix, 46, 0) && finderAt(matrix, 0, 46)).toBe(true);
    expect(matrix[6]?.slice(8, 45).map((dark, i) => dark === (i % 2 === 0))).not.toContain(false);
    expect(matrix[45]?.[8]).toBe(true);
  });

  it("writes one SVG path of unit squares inside the quiet zone, and refuses text that does not fit", () => {
    const path = qrPath(qrMatrix("hello"), 4);
    expect(path.startsWith("M4 4h1v1h-1z")).toBe(true);
    expect(path).toMatch(/^(M\d+ \d+h1v1h-1z)+$/);
    expect(() => qrMatrix("x".repeat(3000))).toThrow("Too much text");
  });
});
