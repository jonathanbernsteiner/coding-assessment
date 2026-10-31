/** The settings server actions: only owners change settings. */
import { randomBytes } from "node:crypto";
import { createSettingsRepository } from "../lib/settings/store.ts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { logInAction } from "../app/r/login/actions.ts";
import { saveSenderAction, saveTemplateAction, sendTestEmailAction } from "../app/r/settings/emails/actions.ts";
import { DEFAULT_EMAIL_SETTINGS, loadEmailSettings } from "../lib/mail/email-settings.ts";
import { TEST_EMAIL_MESSAGES } from "../lib/mail/test-email.ts";
import { SETTINGS_ACTION_MESSAGES } from "../lib/server/settings-action.ts";
import { createJsonFileSettingsRepository } from "../lib/settings/json-file-repository.ts";
import { SETTINGS_KEY_ENV } from "../lib/settings/secret-box.ts";
import { START } from "./helpers.ts";
import { addActiveMember, createTeamContext, OWNER, REVIEWER, SHARED_PASSWORD, type TeamTestContext } from "./team-helpers.ts";

const request = vi.hoisted(() => ({ cookies: new Map<string, string>() }));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (request.cookies.has(name) ? { value: request.cookies.get(name) } : undefined),
    set: (name: string, value: string) => request.cookies.set(name, value),
    delete: (options: { readonly name: string }) => request.cookies.delete(options.name),
  }),
  headers: async () => new Headers({ host: "coding-assessment.example.test", "x-forwarded-proto": "https", "x-forwarded-for": "203.0.113.7" }),
}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: () => {
    throw new Error("NEXT_REDIRECT");
  },
}));

const SENDER = { senderName: "Coding Assessment Hiring", replyTo: "hiring@example.org" };
const INVITATION = { subject: "{{firstName}}, your invite", body: "Hi {{firstName}}\n\n{{link}}" };

describe("settings actions", () => {
  let ctx: TeamTestContext;
  beforeEach(async () => {
    ctx = await createTeamContext();
    vi.stubEnv("DATA_DIR", ctx.dataDir);
    vi.stubEnv("REVIEWER_PASSWORD", SHARED_PASSWORD);
    vi.stubEnv("STORAGE_BACKEND", "local");
    vi.stubEnv(SETTINGS_KEY_ENV, randomBytes(32).toString("base64"));
    // These teammates have no two-factor; the rule (on unless turned off) would refuse their logins.
    await createSettingsRepository({ backend: "local", dataDir: ctx.dataDir }).write("security", { requireTwoFactor: false });
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(START);
    request.cookies.clear();
    await addActiveMember(ctx.deps, OWNER);
    await addActiveMember(ctx.deps, REVIEWER);
  });
  afterEach(async () => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    await ctx.cleanup();
  });

  const settings = () => createJsonFileSettingsRepository(ctx.dataDir);

  async function logInAs(member: { readonly email: string; readonly password: string }): Promise<void> {
    const form = new FormData();
    form.set("email", member.email);
    form.set("password", member.password);
    form.set("next", "/r/settings/emails");
    await logInAction({ error: null }, form).catch(() => undefined);
  }

  it("refuse anyone signed out, and a reviewer, without storing anything", async () => {
    expect(await saveSenderAction(SENDER)).toEqual({ ok: false, message: SETTINGS_ACTION_MESSAGES.loggedOut });
    await logInAs(REVIEWER);
    expect(await saveSenderAction(SENDER)).toEqual({ ok: false, message: SETTINGS_ACTION_MESSAGES.ownersOnly });
    expect(await saveTemplateAction("invitation", INVITATION)).toEqual({ ok: false, message: SETTINGS_ACTION_MESSAGES.ownersOnly });
    expect(await sendTestEmailAction("invitation", INVITATION)).toEqual({ ok: false, message: SETTINGS_ACTION_MESSAGES.ownersOnly });
    expect(await loadEmailSettings(settings())).toEqual(DEFAULT_EMAIL_SETTINGS);
  });

  it("let an owner save the sender and one template at a time, after the same checks as the page", async () => {
    await logInAs(OWNER);
    expect(await saveTemplateAction("invitation", { ...INVITATION, body: "no link" })).toMatchObject({ ok: false, problems: { body: [expect.stringMatching(/link/)] } });
    expect(await saveTemplateAction("invitation", { ...INVITATION, body: "Hi {{role}}\n\n{{link}}" })).toMatchObject({ ok: false, problems: { body: [expect.stringMatching(/not available/)] } });
    expect(await saveTemplateAction("newsletter", INVITATION)).toMatchObject({ ok: false });
    expect(await saveSenderAction({ ...SENDER, senderName: 'Coding Assessment "HR"' })).toMatchObject({ ok: false, problems: { senderName: [expect.any(String)] } });
    // The reply-to is not the sender's: Organisation's candidate contact, whatever the form sends.
    expect(await saveSenderAction(SENDER)).toMatchObject({ ok: true, settings: { senderName: SENDER.senderName, replyTo: "support@example.org" } });
    const saved = { senderName: SENDER.senderName, replyTo: "support@example.org" };
    expect(await saveTemplateAction("invitation", INVITATION)).toMatchObject({ ok: true, settings: { ...saved, templates: { invitation: INVITATION, re_record: DEFAULT_EMAIL_SETTINGS.templates.re_record } } });
    expect(await loadEmailSettings(settings())).toMatchObject({ ...saved, templates: { invitation: INVITATION } });
  });

  it("answer a test send with the rendered email and why it did not go out while sending is off", async () => {
    await logInAs(OWNER);
    const tested = await sendTestEmailAction("teammate_invitation", { subject: "Welcome {{firstName}}", body: "Hi {{name}}, {{inviter}} added you as {{role}}.\n\n{{link}}" });
    expect(tested).toMatchObject({ ok: true, result: { outcome: "not-sent", reason: TEST_EMAIL_MESSAGES.mailOff, email: { subject: "Welcome Ada" } } });
    expect(tested.ok && tested.result.outcome === "not-sent" ? tested.result.email.text : "").toContain(`${OWNER.name} added you as Reviewer.`);
    expect(await sendTestEmailAction("invitation", { subject: "x", body: "no link" })).toMatchObject({ ok: false });
  });
});
