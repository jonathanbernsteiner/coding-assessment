import { describe, expect, it } from "vitest";
import nextConfig from "../next.config.ts";
import { config as proxyConfig } from "../proxy.ts";
import { contentSecurityPolicy, EMAIL_PREVIEW_CSP, newNonce, PERMISSIONS_POLICY, policyFor, policyOptionsFromEnv, securityHeaders } from "../lib/server/security-headers.ts";
import { pickTrustedOrigin } from "../lib/server/trusted-origin.ts";

const NONCE = "bm9uY2Utbm9uY2Utbm9uYw==";
const PRODUCTION = { isDev: false, isPreview: false, supabaseUrl: "https://abcdefgh.supabase.co", nonce: NONCE };
const directivesOf = (csp: string) => new Map(csp.split("; ").map((part) => [part.split(" ")[0] ?? "", part.split(" ").slice(1)] as const));

describe("security headers", () => {
  it("lets the candidate page frame VS Code from Vercel Sandbox, play videos from Storage and nothing else from outside", () => {
    const csp = directivesOf(contentSecurityPolicy(PRODUCTION));
    expect(csp.get("default-src")).toEqual(["'self'"]);
    expect(csp.get("frame-src")).toEqual(["'self'", "https://*.vercel.run"]);
    expect(csp.get("media-src")).toEqual(["'self'", "blob:", "https://abcdefgh.supabase.co"]);
    expect(csp.get("connect-src")).toEqual(["'self'", "https://abcdefgh.supabase.co"]);
    expect(csp.get("object-src")).toEqual(["'none'"]);
    expect(csp.get("frame-ancestors")).toEqual(["'self'"]);
    expect(csp.get("form-action")).toEqual(["'self'"]);
    expect(csp.get("base-uri")).toEqual(["'self'"]);
  });

  it("runs only scripts with this response's nonce and what they load: no 'unsafe-inline' for scripts", () => {
    const csp = directivesOf(contentSecurityPolicy(PRODUCTION));
    expect(csp.get("script-src")).toEqual(["'self'", `'nonce-${NONCE}'`, "'strict-dynamic'"]);
    expect(csp.get("script-src")).not.toContain("'unsafe-inline'");
    // Inline styles stay allowed (React's style attributes cannot carry a nonce).
    expect(csp.get("style-src")).toEqual(["'self'", "'unsafe-inline'"]);
  });

  it("draws a fresh 128-bit nonce for every response, in the form Next.js reads from the policy", () => {
    const nonces = Array.from({ length: 50 }, () => newNonce());
    expect(new Set(nonces).size).toBe(50);
    for (const nonce of nonces) {
      expect(nonce).toMatch(/^[A-Za-z0-9+/]{22}==$/);
      expect(atob(nonce)).toHaveLength(16);
    }
  });

  it("adds eval and the websocket only in next dev, the Vercel toolbar only on Previews, and a wildcard only without SUPABASE_URL", () => {
    expect(contentSecurityPolicy(PRODUCTION)).not.toMatch(/unsafe-eval|ws:|vercel\.live/);
    expect(contentSecurityPolicy({ ...PRODUCTION, isDev: true })).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic' 'unsafe-eval'.*connect-src [^;]* ws:/);
    expect(contentSecurityPolicy({ ...PRODUCTION, isPreview: true })).toContain("frame-src 'self' https://*.vercel.run https://vercel.live");
    expect(contentSecurityPolicy({ ...PRODUCTION, supabaseUrl: undefined })).toContain("media-src 'self' blob: https://*.supabase.co");
    expect(contentSecurityPolicy({ ...PRODUCTION, supabaseUrl: "not a url" })).toContain("https://*.supabase.co");
    expect(policyOptionsFromEnv({ NODE_ENV: "production", VERCEL_ENV: "preview", SUPABASE_URL: "https://x.supabase.co" })).toEqual({ isDev: false, isPreview: true, supabaseUrl: "https://x.supabase.co" });
  });

  it("gives the email preview its sandbox and every other path the nonce policy", () => {
    expect(policyFor("/r/invites/abc123/email", PRODUCTION)).toBe(EMAIL_PREVIEW_CSP);
    expect(EMAIL_PREVIEW_CSP).toMatch(/^sandbox; default-src 'none'/);
    for (const path of ["/r/invites/abc123", "/r/invites/abc/email/x", "/c/abc", "/r/login", "/"]) expect(policyFor(path, PRODUCTION)).toBe(contentSecurityPolicy(PRODUCTION));
  });

  it("sends HSTS, no framing by others, no sniffing, no referrer, and the camera, microphone and screen to our own page only", () => {
    const headers = Object.fromEntries(securityHeaders().map(({ key, value }) => [key, value]));
    expect(headers["Strict-Transport-Security"]).toBe("max-age=63072000; includeSubDomains");
    expect(headers["X-Frame-Options"]).toBe("SAMEORIGIN");
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["Referrer-Policy"]).toBe("no-referrer");
    expect(headers["Cross-Origin-Opener-Policy"]).toBe("same-origin");
    expect(headers["X-Robots-Tag"]).toBe("noindex, nofollow");
    expect(PERMISSIONS_POLICY).toContain("camera=(self), microphone=(self), display-capture=(self)");
    expect(PERMISSIONS_POLICY).toContain("geolocation=()");
  });

  it("wires the fixed headers into next.config for every path and leaves the policy to the proxy", async () => {
    const rules = (await nextConfig.headers?.()) ?? [];
    expect(rules.map(({ source }) => source)).toEqual(["/:path*", "/fonts/:file*"]);
    // A second policy from next.config would be enforced on top of the proxy's and block its nonce scripts.
    expect(rules.flatMap(({ headers }) => headers.map(({ key }) => key))).not.toContain("Content-Security-Policy");
    // The emails' self-hosted Inter: only CORS, for mail apps and the sandboxed preview.
    expect(rules[1]?.headers).toEqual([{ key: "Access-Control-Allow-Origin", value: "*" }]);
    expect(rules[0]?.headers.map(({ key }) => key)).toContain("Strict-Transport-Security");
  });

  it("runs the proxy on every page and route but Next.js's static files, the public folder and /api", () => {
    const matcher = new RegExp(`^${proxyConfig.matcher[0] ?? ""}$`);
    for (const path of ["/", "/c/abc", "/c/abc/open", "/c/abc/record", "/r", "/r/login", "/r/dashboard", "/r/invites/x/email", "/not-a-page"]) expect(path).toMatch(matcher);
    for (const path of ["/_next/static/chunks/a.js", "/_next/image", "/api/ssh/abc", "/api/walkthrough/abc/chunks", "/brand/favicon.svg", "/fonts/inter.woff2", "/coding-assessment.tgz", "/coding-challenge.tgz"]) expect(path).not.toMatch(matcher);
  });
});

describe("the origin in Forgot password's link", () => {
  const APP = "https://coding-assessment.vercel.app";
  const VERCEL = { NODE_ENV: "production", VERCEL_URL: "coding-assessment-abc123.vercel.app", VERCEL_BRANCH_URL: "coding-assessment-git-main.vercel.app" };

  it("takes the request's own origin only when it is one of our deployments", () => {
    expect(pickTrustedOrigin(APP, APP, VERCEL)).toBe(APP);
    expect(pickTrustedOrigin("https://coding-assessment-abc123.vercel.app", APP, VERCEL)).toBe("https://coding-assessment-abc123.vercel.app");
    expect(pickTrustedOrigin("https://coding-assessment-git-main.vercel.app", APP, VERCEL)).toBe("https://coding-assessment-git-main.vercel.app");
  });

  it("falls back to APP_BASE_URL for a forged Host, and allows localhost in development only", () => {
    expect(pickTrustedOrigin("https://evil.example", APP, VERCEL)).toBe(APP);
    expect(pickTrustedOrigin("http://localhost:3215", APP, VERCEL)).toBe(APP);
    expect(pickTrustedOrigin("http://localhost:3215", APP, { NODE_ENV: "development" })).toBe("http://localhost:3215");
    expect(pickTrustedOrigin("http://localhost.evil.example", APP, { NODE_ENV: "development" })).toBe(APP);
  });
});
