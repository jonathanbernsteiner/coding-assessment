/** The mail seam: when sending counts as set up, and the Resend adapter's request and failures. */
import { describe, expect, it } from "vitest";
import { MailSendError } from "../lib/mail/mailer.ts";
import { createResendMailer, RESEND_EMAILS_URL } from "../lib/mail/resend.ts";
import { mailSetup } from "../lib/mail/setup.ts";

const KEY = "re_test1234567890abcdef";
const MESSAGE = { to: "ada@example.com", subject: "[Coding Assessment] Assessment invitation", html: "<p>Hi</p>", text: "Hi", replyTo: "support@example.org" };

describe("mail setup", () => {
  it("is not ready while either variable is missing, and says which", () => {
    expect(mailSetup({})).toEqual({ isReady: false, problem: "RESEND_API_KEY and INVITE_FROM not set" });
    expect(mailSetup({ RESEND_API_KEY: KEY, INVITE_FROM: " " })).toEqual({ isReady: false, problem: "INVITE_FROM not set" });
    expect(mailSetup({ INVITE_FROM: "noreply@example.org" })).toEqual({ isReady: false, problem: "RESEND_API_KEY not set" });
  });

  it("refuses values that cannot work, without repeating them", () => {
    const badKey = mailSetup({ RESEND_API_KEY: "sk_live_secret_value", INVITE_FROM: "noreply@example.org" });
    expect(badKey).toMatchObject({ isReady: false });
    expect(JSON.stringify(badKey)).not.toContain("sk_live_secret_value");
    expect(mailSetup({ RESEND_API_KEY: KEY, INVITE_FROM: "Coding Assessment <not an address>" })).toMatchObject({ isReady: false });
  });

  it("is ready with a Resend key and a plain or named sender", () => {
    expect(mailSetup({ RESEND_API_KEY: KEY, INVITE_FROM: "noreply@example.org" })).toEqual({ isReady: true, backend: "resend", apiKey: KEY, from: "noreply@example.org" });
    expect(mailSetup({ RESEND_API_KEY: KEY, INVITE_FROM: "Coding Assessment <noreply@example.org>" })).toMatchObject({ isReady: true, from: "Coding Assessment <noreply@example.org>" });
  });
});

function fakeFetch(response: () => Response | Promise<Response>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetcher = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return response();
  }) as unknown as typeof fetch;
  return { fetcher, calls };
}

describe("Resend mailer", () => {
  it("posts one email with the sender, recipient, both bodies and the reply-to", async () => {
    const { fetcher, calls } = fakeFetch(() => Response.json({ id: "email-1" }));
    const sent = await createResendMailer({ apiKey: KEY, from: "Coding Assessment <noreply@example.org>", fetch: fetcher }).send(MESSAGE);
    expect(sent).toEqual({ id: "email-1" });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe(RESEND_EMAILS_URL);
    expect(calls[0]?.init.method).toBe("POST");
    expect(new Headers(calls[0]?.init.headers).get("authorization")).toBe(`Bearer ${KEY}`);
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      from: "Coding Assessment <noreply@example.org>",
      to: ["ada@example.com"],
      subject: MESSAGE.subject,
      html: MESSAGE.html,
      text: MESSAGE.text,
      reply_to: "support@example.org",
    });
  });

  it("fails with Resend's own message, never with the key", async () => {
    const { fetcher } = fakeFetch(() => Response.json({ statusCode: 403, message: "The example.org domain is not verified." }, { status: 403 }));
    const sending = createResendMailer({ apiKey: KEY, from: "noreply@example.org", fetch: fetcher }).send(MESSAGE);
    await expect(sending).rejects.toBeInstanceOf(MailSendError);
    await expect(sending).rejects.toThrow("Resend answered HTTP 403: The example.org domain is not verified.");
    await expect(sending).rejects.not.toThrow(KEY);
  });

  it("fails on a non JSON error page, an unreachable API and a reply without an id", async () => {
    const page = fakeFetch(() => new Response("<html>Bad gateway</html>", { status: 502 }));
    await expect(createResendMailer({ apiKey: KEY, from: "a@example.org", fetch: page.fetcher }).send(MESSAGE)).rejects.toThrow("HTTP 502: <html>Bad gateway</html>");
    const down = fakeFetch(() => Promise.reject(new TypeError("fetch failed")));
    await expect(createResendMailer({ apiKey: KEY, from: "a@example.org", fetch: down.fetcher }).send(MESSAGE)).rejects.toThrow("Resend could not be reached");
    const odd = fakeFetch(() => Response.json({ ok: true }));
    await expect(createResendMailer({ apiKey: KEY, from: "a@example.org", fetch: odd.fetcher }).send(MESSAGE)).rejects.toThrow("sent no id back");
  });
});

describe("the outbox mail backend", () => {
  it("is ready with MAIL_BACKEND=outbox and writes every email to a file instead of sending", async () => {
    const { mkdtemp, readdir, readFile, rm } = await import("node:fs/promises");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const { createOutboxMailer } = await import("../lib/mail/outbox-mailer.ts");
    expect(mailSetup({ MAIL_BACKEND: "outbox", DATA_DIR: "/data" })).toEqual({ isReady: true, backend: "outbox", dir: "/data/outbox", from: "Coding Assessment <noreply@assessment.local>" });
    expect(mailSetup({ MAIL_BACKEND: "outbox", MAIL_OUTBOX_DIR: "/mail" })).toMatchObject({ isReady: true, dir: "/mail" });
    const dir = await mkdtemp(join(tmpdir(), "outbox-"));
    const lines: string[] = [];
    const sent = await createOutboxMailer(dir, () => new Date("2026-10-24T16:00:00.000Z"), (line) => lines.push(line)).send({ to: "ada@example.com", subject: "Hi", html: "<p>Hi</p>", text: "Hi", replyTo: "team@example.org" });
    const files = await readdir(dir);
    expect(files).toEqual([sent.id]);
    expect(JSON.parse(await readFile(join(dir, sent.id), "utf8"))).toMatchObject({ to: "ada@example.com", subject: "Hi" });
    expect(lines[0]).toContain('"Hi" to ada@example.com');
    await rm(dir, { recursive: true, force: true });
  });
});
