import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "@playwright/test";

// The test talks to the Vercel Sandbox API itself (writing NOTES.md, stopping sandboxes).
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const PORT = 3100;
const MINUTE_MS = 60_000;

/** One data folder per run, shared by the dev server and the test (workers inherit the env). */
process.env.E2E_DATA_DIR ??= mkdtempSync(join(tmpdir(), "assessment-pw-"));

/** Fake camera and microphone, auto-accepted prompts, and the entire screen picked in the share dialog. */
const FAKE_MEDIA_FLAGS = [
  "--use-fake-ui-for-media-stream",
  "--use-fake-device-for-media-stream",
  "--auto-select-desktop-capture-source=Entire screen",
];

export default defineConfig({
  testDir: "e2e",
  timeout: 15 * MINUTE_MS,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    browserName: "chromium",
    permissions: ["camera", "microphone"],
    viewport: { width: 1440, height: 900 },
    launchOptions: { args: FAKE_MEDIA_FLAGS },
    trace: "retain-on-failure",
  },
  webServer: {
    command: `pnpm exec next dev --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 2 * MINUTE_MS,
    env: {
      DATA_DIR: process.env.E2E_DATA_DIR,
      // Never send real email from a test, whatever .env.local holds (an empty value wins over it).
      RESEND_API_KEY: "",
      // Every walkthrough clock shortened; explore stays long enough to click Start recording now.
      WALKTHROUGH_BREATHER_SECONDS: "2",
      WALKTHROUGH_EXPLORE_SECONDS: "30",
      WALKTHROUGH_READ_SECONDS: "1",
      WALKTHROUGH_ANSWER_SECONDS: "3",
    },
  },
});
