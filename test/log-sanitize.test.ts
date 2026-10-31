import { afterEach, describe, expect, it, vi } from "vitest";
import { logError, logWarning } from "../lib/log.ts";

/** A candidate's link token: 64 hex characters (lib/invite/new-invite.ts). */
const TOKEN = "ab".repeat(32);
const JWT = ["eyJhbGciOiJIUzI1NiJ9", Buffer.from('{"url":"fake/media"}').toString("base64url"), "not-a-real-signature-only-a-dummy"].join(".");
const SIGNED_URL = `https://abcd.supabase.co/storage/v1/object/sign/coding-assessment/media/${TOKEN}/q1-screen.mp4?token=${JWT}`;

const printed = (spy: { mock: { calls: unknown[][] } }) => spy.mock.calls.flat().map((part) => String(part)).join("\n");

describe("server log never carries a candidate's link token or a signed URL", () => {
  afterEach(() => vi.restoreAllMocks());

  it("logs an Error whose message and cause hold a signed storage URL without the token, the query or the JWT", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const cause = { message: `fetch failed for ${SIGNED_URL}`, statusCode: "400" };
    logError("Read clip", new Error(`Storage said no: ${SIGNED_URL}`, { cause }));
    const text = printed(spy);
    expect(text).not.toContain(TOKEN);
    expect(text).not.toContain(JWT);
    expect(text).not.toContain("?token=");
    expect(text).toContain("[assessment] Read clip: Storage said no:");
    expect(text).toContain("https://abcd.supabase.co/storage/v1/object/sign/coding-assessment/media/abababab…/q1-screen.mp4");
    expect(text).toContain("fetch failed for");
  });

  it("keeps the stack's file:line frames", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    logError("Step", new Error("boom"));
    expect(printed(spy)).toMatch(/log-sanitize\.test\.ts:\d+:\d+/);
  });

  it("sanitises plain objects (a Supabase error) and warnings too", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    logError("Supabase", { message: "row missing", details: `key media/${TOKEN}/q1.mp4` });
    logWarning(`Archive of ${TOKEN}`, new Error(`see ${SIGNED_URL}`));
    const text = `${printed(errorSpy)}\n${printed(warnSpy)}`;
    expect(text).toContain("row missing");
    expect(text).not.toContain(TOKEN);
    expect(text).not.toContain(JWT);
  });
});
