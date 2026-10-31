/** Hosted storage needs the bucket's name from SUPABASE_BUCKET: the code names no bucket of its own. */
import { describe, expect, it } from "vitest";
import { loadConfig } from "../lib/config.ts";

const HOSTED = { STORAGE_BACKEND: "supabase", SUPABASE_URL: "https://abcd.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service-role-key" };

describe("hosted storage config", () => {
  it("takes the bucket from SUPABASE_BUCKET", () => {
    expect(loadConfig({ ...HOSTED, SUPABASE_BUCKET: "assessment-files" }).storage).toEqual({
      backend: "supabase",
      url: HOSTED.SUPABASE_URL,
      serviceRoleKey: HOSTED.SUPABASE_SERVICE_ROLE_KEY,
      bucket: "assessment-files",
    });
  });

  it("refuses to start without SUPABASE_BUCKET, unset or empty", () => {
    expect(() => loadConfig(HOSTED)).toThrow(/SUPABASE_BUCKET/);
    expect(() => loadConfig({ ...HOSTED, SUPABASE_BUCKET: "" })).toThrow(/SUPABASE_BUCKET/);
  });

  it("needs no bucket for local files", () => {
    expect(loadConfig({}).storage.backend).toBe("local");
  });
});
