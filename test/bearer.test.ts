import { describe, expect, it } from "vitest";
import { hasBearerSecret } from "../lib/server/bearer.ts";

const SECRET = "local-test-cron-secret-123";

describe("cron bearer check", () => {
  it("accepts only the exact secret", () => {
    expect(hasBearerSecret(`Bearer ${SECRET}`, SECRET)).toBe(true);
    expect(hasBearerSecret(`Bearer ${SECRET}x`, SECRET)).toBe(false);
    expect(hasBearerSecret("Bearer wrong", SECRET)).toBe(false);
    expect(hasBearerSecret(SECRET, SECRET)).toBe(false);
    expect(hasBearerSecret(null, SECRET)).toBe(false);
  });
});
