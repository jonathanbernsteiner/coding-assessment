import { existsSync } from "node:fs";
import { defineConfig } from "vitest/config";

// Tests against the real Supabase project with SUPABASE_* from .env.local, on throwaway tables
// and a throwaway bucket (test/supabase/global-setup.ts). Never part of `pnpm test`.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const SUPABASE_TIMEOUT_MS = 60_000;

export default defineConfig({
  test: {
    include: ["test/supabase/**/*.supabase.ts"],
    environment: "node",
    globalSetup: ["test/supabase/global-setup.ts"],
    testTimeout: SUPABASE_TIMEOUT_MS,
    hookTimeout: SUPABASE_TIMEOUT_MS,
    fileParallelism: false,
  },
});
