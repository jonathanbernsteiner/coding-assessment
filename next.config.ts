import type { NextConfig } from "next";
import { securityHeaders } from "./lib/server/security-headers.ts";

/** Every starter file. Turbopack's trace leaves out dot folders (.github) even when a pattern names them. */
const STARTER_FILES = ["./challenges/*/starter/**/*"];
/** Folders of the repo that only the tests and the database tooling use. */
const DEV_ONLY_FILES = ["test/**", "e2e/**", "supabase/**", ".env*"];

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
  outputFileTracingIncludes: { "/c/[token]": STARTER_FILES, "/r/assessments/[id]": STARTER_FILES },
  // The tracer also picked up test folders (tests, migrations, the local env file):
  // nothing reads them at runtime, they only made every function about 6 MB bigger to load on a cold start.
  outputFileTracingExcludes: { "/**": DEV_ONLY_FILES },
  // proxy.ts fronts /r, which caps request bodies at 10 MB by default: the local upload route takes a 50 MB zip.
  experimental: { proxyClientMaxBodySize: "60mb" },
  redirects: async () => [
    // Challenges are called Assessments in the UI: old links and bookmarks land on the new paths.
    { source: "/r/challenges", destination: "/r/assessments", permanent: true },
    { source: "/r/challenges/:path*", destination: "/r/assessments/:path*", permanent: true },
    // The reviewers' old home: answered before any page renders, so a quick next click never cuts a
    // streaming redirect short ("The destination stream errored" in the dev log).
    { source: "/r", destination: "/r/dashboard", permanent: false },
  ],
  // HSTS, framing, referrer, permissions and robots headers on every response (lib/server/security-headers.ts).
  // The Content-Security-Policy carries a fresh script nonce per response, so proxy.ts sets it.
  async headers() {
    return [
      { source: "/:path*", headers: [...securityHeaders()] },
      // The emails' Inter (lib/mail/invite-layout.ts): a mail app or the sandboxed Settings preview fetches it cross-origin.
      { source: "/fonts/:file*", headers: [{ key: "Access-Control-Allow-Origin", value: "*" }] },
    ];
  },
};

export default nextConfig;
