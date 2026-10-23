import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    environment: "node",
    coverage: {
      provider: "v8",
      include: ["lib/**/*.ts"],
      // The real sandbox gateway is covered by `pnpm e2e`, not by unit tests.
      exclude: ["lib/workspace-gateway.ts", "lib/services/index.ts"],
    },
  },
});
