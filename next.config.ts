import type { NextConfig } from "next";
import { EMAIL_PREVIEW_CSP, securityHeaders } from "./lib/server/security-headers.ts";

/** Every starter file. Turbopack's trace leaves out dot folders (.github) even when a pattern names them. */
const STARTER_FILES = ["./challenges/*/starter/**/*"];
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
  outputFileTracingExcludes: { "/**": DEV_ONLY_FILES },
  // proxy.ts fronts /r, which caps request bodies at 10 MB by default: the local upload route takes a 50 MB zip.
  experimental: { proxyClientMaxBodySize: "60mb" },
  redirects: async () => [
    { source: "/r/challenges", destination: "/r/assessments", permanent: true },
    { source: "/r/challenges/:path*", destination: "/r/assessments/:path*", permanent: true },
    { source: "/r", destination: "/r/dashboard", permanent: false },
  ],
  // CSP, HSTS, framing, referrer, permissions and robots headers on every response (lib/server/security-headers.ts).
  async headers() {
    const options = { isDev: process.env.NODE_ENV === "development", isPreview: process.env.VERCEL_ENV === "preview", supabaseUrl: process.env.SUPABASE_URL };
    return [
      { source: "/:path*", headers: [...securityHeaders(options)] },
      // The emails' Inter (lib/mail/invite-layout.ts): a mail app or the sandboxed Settings preview fetches it cross-origin.
      { source: "/fonts/:file*", headers: [{ key: "Access-Control-Allow-Origin", value: "*" }] },
      // The email preview's own CSP, after the global one so it replaces it (security review, finding 15).
      { source: "/r/invites/:reviewId/email", headers: [{ key: "Content-Security-Policy", value: EMAIL_PREVIEW_CSP }] },
    ];
  },
};

export default nextConfig;
