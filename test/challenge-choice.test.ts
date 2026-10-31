/** Which challenge an invite is for: stored on the invite and chosen in the dialog, Library Loans by default. */
import { SAMPLE } from "./challenge.ts";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { inviteAction } from "../app/r/invites/actions.ts";
import { InviteDialog } from "../components/admin/invite-dialog.tsx";
import { inviteFormSchema } from "../lib/admin/forms.ts";
import { inviteCandidate } from "../lib/admin/invite-candidate.ts";
import { buildInvite } from "../lib/invite/new-invite.ts";
import { inviteSchema } from "../lib/invite/schema.ts";
import { createInvite } from "../lib/services/create-invite.ts";
import { sessionToken } from "../lib/server/reviewer-auth.ts";
import { createTestContext, START, type TestContext } from "./helpers.ts";
import { adminDepsOf, createMemoryMailer, ORIGIN } from "./mail-helpers.ts";

const PASSWORD = "correct horse battery staple";
const session = vi.hoisted(() => ({ cookie: undefined as string | undefined }));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === "reviewer_session" && session.cookie !== undefined ? { value: session.cookie } : undefined) }),
  headers: async () => new Headers({ host: "coding-assessment.example.test", "x-forwarded-proto": "https" }),
}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

const ADA = { name: "Ada Lovelace", email: "ada@example.com" };
const textOf = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const dialog = (challenges: readonly { id: string; title: string }[]) =>
  renderToStaticMarkup(createElement(InviteDialog, { isMailReady: false, challenges, onClose: () => {} }));

describe("an invite's challenge", () => {
  let ctx: TestContext | null = null;
  afterEach(async () => {
    await ctx?.cleanup();
    ctx = null;
  });

  it("is Library Loans for invites stored before there was a choice", () => {
    const { challengeId: _left, ...older } = buildInvite({ ...ADA, challengeId: "library-loans" }, SAMPLE, START);
    expect(inviteSchema.parse(older).challengeId).toBe("library-loans");
  });

  it("defaults to Library Loans, is stored, and sets the deadline from the challenge's deadlineDays", async () => {
    const context = await createTestContext();
    ctx = context;
    const invite = await createInvite(context.deps, ADA);
    expect(invite.challengeId).toBe("library-loans");
    expect((await context.deps.invites.findByToken(invite.token))?.challengeId).toBe("library-loans");
    // START is Oct 23 (PT); 7 days later at 11:59 PM PDT.
    expect(invite.deadline).toBe("2026-10-31T06:59:59.000Z");
    expect((await createInvite(context.deps, { ...ADA, challengeId: "library-loans" })).challengeId).toBe("library-loans");
    await expect(createInvite(context.deps, { ...ADA, challengeId: "nope" })).rejects.toThrow(/No challenge with this id|Unknown challenge/);
  });

  it("counts a duplicate only within the same challenge", async () => {
    const context = await createTestContext();
    ctx = context;
    // An invite for a challenge this build no longer has: stored records keep any well formed id.
    await context.deps.invites.create({ ...buildInvite({ ...ADA, challengeId: "library-loans" }, SAMPLE, START), challengeId: "data-pipeline" });
    const deps = adminDepsOf(context, createMemoryMailer().mailer);
    const form = inviteFormSchema.parse(ADA);
    expect(form.challengeId).toBe("library-loans");
    expect((await inviteCandidate(deps, form, ORIGIN)).invite.challengeId).toBe("library-loans");
    await expect(inviteCandidate(deps, form, ORIGIN)).rejects.toThrow("has already been invited to this assessment");
  });
});

describe("the invite dialog's challenge field", () => {
  it("picks Library Loans while it is the only challenge, and keeps the field open, not a dead locked control", () => {
    const html = dialog([{ id: "library-loans", title: "Library Loans" }]);
    expect(html).toContain('<input type="hidden" name="challengeId" value="library-loans"/>');
    expect(html).toMatch(/<button id="[^"]+" type="button" class="ui-input ui-select-trigger" role="combobox"/);
    expect(html).not.toMatch(/role="combobox"[^>]* disabled=""/);
    expect(textOf(html)).toContain("Assessment Library Loans");
  });

  it("offers every challenge, the first one chosen, once there are several", () => {
    const html = dialog([{ id: "library-loans", title: "Library Loans" }, { id: "data-pipeline", title: "Data Pipeline" }]);
    expect(html).toContain('<input type="hidden" name="challengeId" value="library-loans"/>');
    expect(html).toMatch(/<button id="[^"]+" type="button" class="ui-input ui-select-trigger" role="combobox"(?:(?!disabled).)*><span class="ui-select-value">Library Loans<\/span>/);
  });
});

describe("the company page's invite action", () => {
  let ctx: TestContext;
  beforeEach(async () => {
    ctx = await createTestContext();
    vi.stubEnv("DATA_DIR", ctx.dataDir);
    vi.stubEnv("REVIEWER_PASSWORD", PASSWORD);
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("INVITE_FROM", "");
    session.cookie = sessionToken(PASSWORD);
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    await ctx.cleanup();
  });

  it("stores the chosen challenge and refuses one this app does not have", async () => {
    expect(await inviteAction({ ...ADA, challengeId: "nope" })).toEqual({ ok: false, message: "Choose an assessment from the list." });
    const result = await inviteAction({ ...ADA, challengeId: "library-loans" });
    expect(result.ok).toBe(true);
    const [stored] = await ctx.deps.invites.listByEmail("ada@example.com");
    expect(stored?.challengeId).toBe("library-loans");
  });
});
