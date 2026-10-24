import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The sandbox SDK talks to the Vercel API from Node; load it as is instead of bundling it.
  serverExternalPackages: ["@vercel/sandbox"],
  poweredByHeader: false,
  // next dev would otherwise write an AGENTS.md into the repo.
  agentRules: false,
  // A package-lock.json in the home folder must not be taken for the workspace root.
  turbopack: { root: import.meta.dirname },
  // Booting a challenge without its WORKSPACE_SNAPSHOT_ID_<ID> copies challenges/<id>/starter into the sandbox at runtime.
  // The Challenges page shows the starter files of each challenge.
  outputFileTracingIncludes: { "/c/[token]": ["./challenges/*/starter/**/*"], "/r/challenges/[id]": ["./challenges/*/starter/**/*"] },
};

export default nextConfig;
