import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { isCrossSiteWrite, isOpenPath, proxy } from "../proxy.ts";
import { REVIEWER_COOKIE } from "../lib/server/reviewer-auth.ts";

const BASE = "https://coding-assessment.example.test";
const call = (path: string, options: { readonly method?: string; readonly cookie?: string; readonly origin?: string } = {}) =>
  proxy(
    new NextRequest(`${BASE}${path}`, {
      method: options.method ?? "GET",
      headers: { ...(options.cookie === undefined ? {} : { cookie: `${REVIEWER_COOKIE}=${options.cookie}` }), ...(options.origin === undefined ? {} : { origin: options.origin }) },
    }),
  );
const passes = (response: Response) => response.headers.get("x-middleware-next") === "1";

describe("the /r gate", () => {
  it("sends a request without the login cookie to the login, and back after", () => {
    const response = call("/r/submissions");
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(`${BASE}/r/login?next=%2Fr%2Fsubmissions`);
    expect(call("/r/settings/team").headers.get("location")).toBe(`${BASE}/r/login?next=%2Fr%2Fsettings%2Fteam`);
    expect(call("/r/anything/new").headers.get("location")).toBe(`${BASE}/r/login?next=%2Fr`);
  });

  it("answers 401 to writes without the cookie", () => {
    expect(call("/r/invites", { method: "POST" }).status).toBe(401);
  });

  it("lets the login and setup pages through, and anything with the cookie (the pages check it)", () => {
    expect(passes(call("/r/login"))).toBe(true);
    expect(passes(call("/r/login", { method: "POST" }))).toBe(true);
    expect(passes(call("/r/setup/abc"))).toBe(true);
    expect(passes(call("/r/invites", { cookie: "anything" }))).toBe(true);
    expect(isOpenPath("/r/setup")).toBe(false);
    expect(isOpenPath("/r/loginx")).toBe(false);
  });

  it("keeps the list's filters in the way back after the login, also for a page that finds the cookie ended", () => {
    expect(call("/r/submissions?status=reviewed&q=Admin").headers.get("location")).toBe(`${BASE}/r/login?next=%2Fr%2Fsubmissions%3Fstatus%3Dreviewed%26q%3DAdmin`);
    expect(call("/r/submissions?status=reviewed", { cookie: "ended" }).headers.get("x-middleware-request-x-reviewer-path")).toBe("/r/submissions?status=reviewed");
  });

  it("lets Forgot password through without a login, nothing else under it", () => {
    expect(passes(call("/r/login/forgot"))).toBe(true);
    expect(passes(call("/r/login/forgot", { method: "POST" }))).toBe(true);
    expect(isOpenPath("/r/login/forgotten")).toBe(false);
    expect(isOpenPath("/r/login/forgot/x")).toBe(false);
    expect(isOpenPath("/r/email/abc")).toBe(true);
    expect(isOpenPath("/r/email")).toBe(false);
  });

  it("refuses a change sent from another site's page, with or without the cookie", () => {
    expect(call("/r/invites", { method: "POST", cookie: "anything", origin: "https://evil.example" }).status).toBe(403);
    expect(call("/r/login", { method: "POST", origin: "https://evil.example" }).status).toBe(403);
    expect(call("/r/login", { method: "POST", origin: "null" }).status).toBe(403);
    expect(passes(call("/r/invites", { method: "POST", cookie: "anything", origin: BASE }))).toBe(true);
    expect(passes(call("/r/invites", { method: "GET", cookie: "anything", origin: "https://evil.example" }))).toBe(true);
    expect(isCrossSiteWrite(new NextRequest(`${BASE}/r/x`, { method: "POST" }))).toBe(false);
    // next dev may forward under another host name: the Host header the browser used still counts.
    expect(isCrossSiteWrite(new NextRequest("http://127.0.0.1:3215/r/login", { method: "POST", headers: { origin: "http://127.0.0.1:3215", host: "127.0.0.1:3215", "x-forwarded-host": "localhost:3215" } }))).toBe(false);
    const page = proxy(new NextRequest(`${BASE}/r/login`, { method: "POST", headers: { origin: "https://evil.example", accept: "text/html" } }));
    expect(page.status).toBe(403);
    expect(page.headers.get("content-type")).toContain("text/html");
  });
});

describe("the per-response Content-Security-Policy", () => {
  const scriptSrc = (policy: string | null) => (policy ?? "").split("; ").find((part) => part.startsWith("script-src ")) ?? "";
  const nonceOf = (policy: string | null) => /'nonce-([^']+)'/.exec(scriptSrc(policy))?.[1] ?? null;

  it("gives every response its policy, and Next.js the same policy on the request, which it takes the nonce from", () => {
    for (const path of ["/c/abc", "/r/login", "/"]) {
      const response = call(path, { cookie: "anything" });
      const policy = response.headers.get("content-security-policy");
      expect(scriptSrc(policy)).toMatch(/^script-src 'self' 'nonce-[A-Za-z0-9+/]+=*' 'strict-dynamic'/);
      expect(policy).not.toMatch(/script-src[^;]*'unsafe-inline'/);
      expect(response.headers.get("x-middleware-request-content-security-policy")).toBe(policy);
    }
  });

  it("draws a new nonce for every response", () => {
    const nonces = Array.from({ length: 10 }, () => nonceOf(call("/c/abc").headers.get("content-security-policy")));
    expect(nonces.every((nonce) => nonce !== null)).toBe(true);
    expect(new Set(nonces).size).toBe(10);
  });

  it("puts the policy on the gate's own answers too: the login redirect, the 401 and the cross-site refusal", () => {
    expect(call("/r/submissions").headers.get("content-security-policy")).toMatch(/'strict-dynamic'/);
    expect(call("/r/invites", { method: "POST" }).headers.get("content-security-policy")).toMatch(/'strict-dynamic'/);
    expect(call("/r/login", { method: "POST", origin: "https://evil.example" }).headers.get("content-security-policy")).toMatch(/'strict-dynamic'/);
  });

  it("leaves the candidate pages' posts to their own checks: the gate and the cross-site refusal stay under /r", () => {
    // The open route's form post comes with Origin: null (no-referrer); it checks Sec-Fetch-Site itself.
    expect(passes(call("/c/abc/open", { method: "POST", origin: "null" }))).toBe(true);
    expect(passes(call("/c/abc", { method: "POST" }))).toBe(true);
    expect(call("/c/abc").headers.get("x-middleware-request-x-reviewer-path")).toBeNull();
  });

  it("sends the email preview's sandbox policy on its route", () => {
    expect(call("/r/invites/abc/email", { cookie: "anything" }).headers.get("content-security-policy")).toMatch(/^sandbox; default-src 'none'/);
  });
});
