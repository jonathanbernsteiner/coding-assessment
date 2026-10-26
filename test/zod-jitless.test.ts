/** The browser turns zod's JIT off through zod's settings global, without loading zod (instrumentation-client.ts): zod must still read that global. */
import { describe, expect, it } from "vitest";
import { config } from "zod/v4/core";
import { setZodJitless, ZOD_CONFIG_GLOBAL } from "../lib/zod-jitless.ts";

describe("setZodJitless", () => {
  it("is the very object zod reads its settings from", () => {
    const zodSettings = config();
    expect((globalThis as Record<string, unknown>)[ZOD_CONFIG_GLOBAL]).toBe(zodSettings);
    const before = zodSettings.jitless;
    setZodJitless(globalThis);
    expect(config().jitless).toBe(true);
    config({ jitless: before });
  });

  it("leaves the setting for zod to adopt when zod has not loaded yet", () => {
    const scope: Record<string, unknown> = {};
    setZodJitless(scope);
    expect(scope[ZOD_CONFIG_GLOBAL]).toEqual({ jitless: true });
  });
});
