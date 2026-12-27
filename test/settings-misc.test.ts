/** Display name, organisation settings and retention, the Team rows, tab titles, notices after a reopen, the sidebar labels. */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SidebarNav } from "../components/admin/shell/sidebar-nav.tsx";
import { InviteScreen } from "../components/invite-screen.tsx";
import { teamRow, type TeamRowData } from "../components/team/team-rows.tsx";
import { ADMIN_NAV } from "../lib/admin/nav.ts";
import { pageTitle, titleTemplate } from "../lib/admin/page-title.ts";
import { loadOrganisation, organisationFieldProblems, saveOrganisation } from "../lib/settings/organisation.ts";
import { DEFAULT_ORGANISATION } from "../lib/settings/organisation-defaults.ts";
import { retentionSentence } from "../lib/settings/texts.ts";
import { createJsonFileSettingsRepository } from "../lib/settings/json-file-repository.ts";
import { displayNameOf, displayNamesById, initialsOf, storedDisplayName } from "../lib/team/display-name.ts";
import { profileFormSchema } from "../lib/team/forms.ts";
import { listTeam } from "../lib/team/members.ts";
import { updateProfile } from "../lib/team/profile.ts";
import type { Actor, TeamMember } from "../lib/team/schema.ts";
import { isRecordingExpired } from "../lib/walkthrough/retention.ts";
import type { Walkthrough } from "../lib/walkthrough/schema.ts";
import { ADDRESS, addActiveMember, createTeamContext, MAIL_OFF, OWNER, type TeamTestContext } from "./team-helpers.ts";

const asMember = (member: TeamMember): Actor => ({ kind: "member", member });
const textOf = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();

describe("display name", () => {
  let ctx: TeamTestContext;
  let owner: TeamMember;
  beforeEach(async () => {
    ctx = await createTeamContext();
    owner = await addActiveMember(ctx.deps, OWNER);
  });
  afterEach(() => ctx.cleanup());

  it("is the person's own choice, else the initials of the name", () => {
    expect(displayNameOf({ name: "Jordan Blake" })).toBe("JB");
    expect(displayNameOf({ name: "Jordan Blake", displayName: "Jo" })).toBe("Jo");
    expect(displayNameOf({ name: "Jordan Blake", displayName: "  " })).toBe("JB");
    expect(initialsOf("  jean luc  picard ")).toBe("JP");
    expect(displayNamesById([{ id: "a", name: "Ada Lovelace" }, { id: "b", name: "Max", displayName: "MX" }])).toEqual(new Map([["a", "AL"], ["b", "MX"]]));
  });

  it("is stored only when it differs from the initials, so it follows a new name otherwise", () => {
    expect(storedDisplayName("JB", "Jordan Blake")).toBeNull();
    expect(storedDisplayName("", "Jordan Blake")).toBeNull();
    expect(storedDisplayName(" Jo ", "Jordan Blake")).toBe("Jo");
  });

  it("takes up to 3 letters or numbers on the profile form", () => {
    const form = { firstName: "Jordan", lastName: "Blake", email: "support@example.org" };
    expect(profileFormSchema.parse({ ...form, displayName: " JB " }).displayName).toBe("JB");
    expect(profileFormSchema.parse(form).displayName).toBe("");
    expect(profileFormSchema.safeParse({ ...form, displayName: "JBXY" }).error?.issues[0]?.message).toBe("Use at most 3 characters.");
    expect(profileFormSchema.safeParse({ ...form, displayName: "J.B" }).error?.issues[0]?.message).toBe("Use letters and numbers only.");
  });

  it("is saved with the profile and shown in the Team list", async () => {
    const saved = await updateProfile(ctx.deps, asMember(owner), { firstName: "Jordan", lastName: "Blake", email: OWNER.email, displayName: "Jo" }, ADDRESS, MAIL_OFF);
    expect(saved.member.displayName).toBe("Jo");
    expect((await listTeam(ctx.deps)).find(({ id }) => id === owner.id)?.displayName).toBe("Jo");
    const back = await updateProfile(ctx.deps, asMember(saved.member), { firstName: "Jordan", lastName: "Blake", email: OWNER.email, displayName: "JB" }, ADDRESS, MAIL_OFF);
    expect(back.member.displayName).toBeNull();
  });
});

describe("organisation settings", () => {
  let dir = "";
  afterEach(() => rm(dir, { recursive: true, force: true }));

  it("are Coding Assessment, support@example.org and 6 months until saved, and keep a good field when another is broken", async () => {
    dir = await mkdtemp(join(tmpdir(), "organisation-"));
    const settings = createJsonFileSettingsRepository(dir);
    expect(await loadOrganisation(settings)).toEqual({ companyName: "Coding Assessment", contactEmail: "support@example.org", retentionMonths: 6 });
    await saveOrganisation(settings, { companyName: " Coding Assessment AI ", contactEmail: " Hiring@Example.org ", retentionMonths: null });
    expect(await loadOrganisation(settings)).toEqual({ companyName: "Coding Assessment AI", contactEmail: "hiring@example.org", retentionMonths: null });
    await settings.write("organisation", { companyName: "Acme", contactEmail: "not an address", retentionMonths: 7 });
    expect(await loadOrganisation(settings)).toEqual({ companyName: "Acme", contactEmail: DEFAULT_ORGANISATION.contactEmail, retentionMonths: DEFAULT_ORGANISATION.retentionMonths });
  });

  it("refuse an empty name, a bad address and months that are not a choice, by field", async () => {
    expect(Object.keys(organisationFieldProblems({ companyName: " ", contactEmail: "x", retentionMonths: 5 })).sort()).toEqual(["companyName", "contactEmail", "retentionMonths"]);
    expect(organisationFieldProblems({ companyName: "Coding Assessment", contactEmail: "a@b.co", retentionMonths: 12 })).toEqual({});
    dir = await mkdtemp(join(tmpdir(), "organisation-"));
    await expect(saveOrganisation(createJsonFileSettingsRepository(dir), { companyName: "", contactEmail: "a@b.co", retentionMonths: 6 })).rejects.toThrow();
  });

  it("set how long recordings are kept: the cutoff moves with the months, Keep deletes nothing", () => {
    const now = new Date("2026-10-26T12:00:00.000Z");
    const recorded = (iso: string) => ({ recordedAt: iso, recordingDeletedAt: null }) as unknown as Walkthrough;
    expect(isRecordingExpired(recorded("2026-08-01T00:00:00.000Z"), now, 1)).toBe(true);
    expect(isRecordingExpired(recorded("2026-08-01T00:00:00.000Z"), now, 6)).toBe(false);
    expect(isRecordingExpired(recorded("2020-01-01T00:00:00.000Z"), now, null)).toBe(false);
    expect(isRecordingExpired(recorded("2026-04-01T00:00:00.000Z"), now)).toBe(true);
    expect([retentionSentence(6), retentionSentence(1), retentionSentence(null)]).toEqual(["Kept for 6 months, then deleted.", "Kept for 1 month, then deleted.", "Kept by the team, not deleted automatically."]);
  });

  it("name the company and the contact on an expired candidate page", () => {
    const invite = { token: "a".repeat(64), version: 1, deadline: "2026-10-20T06:59:59.999Z", state: { status: "invited", lastError: null } } as never;
    const html = renderToStaticMarkup(h(InviteScreen, { invite, view: "expired", now: new Date(), timeLimitMs: 1_800_000, clientSource: {} as never, organisation: { companyName: "Acme", contactEmail: "hiring@acme.test", retentionMonths: 6 } }));
    expect(textOf(html)).toContain("Please contact Acme at hiring@acme.test if you still want to take the assessment.");
    expect(html).toContain('href="mailto:hiring@acme.test"');
  });
});

describe("the Team table", () => {
  const person = (overrides: Partial<TeamRowData>): TeamRowData => ({ id: "m1", name: "Frankie Weber", email: "frankie@example.org", role: "reviewer", displayName: null, date: "Oct 25, 2026", sortDate: "2026-10-25T10:00:00.000Z", hasTwoFactor: false, ...overrides });
  const cells = (row: ReturnType<typeof teamRow>) => Object.fromEntries(Object.entries(row.cells).map(([id, cell]) => [id, textOf(renderToStaticMarkup(h("div", null, cell)))]));

  it("shows the avatar's display name, the full name with You, and the email under it", () => {
    const row = cells(teamRow(person({ displayName: "FW2" }), { canManage: false, selfId: null, onAction: () => undefined }));
    expect(row).toMatchObject({ user: "FW2 Frankie Weber frankie@example.org", role: "Reviewer", joined: "Oct 25, 2026" });
    expect(cells(teamRow(person({ id: "me" }), { canManage: false, selfId: "me", onAction: () => undefined })).user).toBe("FW Frankie Weber You frankie@example.org");
  });
});

describe("tab titles", () => {
  it("name the page, then the level, then Coding Assessment", () => {
    expect(pageTitle("Team", "Settings")).toBe("Team · Settings · Coding Assessment");
    expect(pageTitle("Ada Lovelace")).toBe("Ada Lovelace · Coding Assessment");
    expect(titleTemplate()).toEqual({ template: "%s · Coding Assessment", default: "Coding Assessment" });
    expect(titleTemplate("Settings")).toEqual({ template: "%s · Settings · Coding Assessment", default: "Settings" });
  });
});

describe("the sidebar's labels", () => {
  it("carry their bold copy, so the current item's bold text keeps its width", () => {
    const html = renderToStaticMarkup(h(SidebarNav, { items: ADMIN_NAV, activeId: "submissions", label: "Main" }));
    ADMIN_NAV.forEach((item) => expect(html).toContain(`data-label="${item.label}">${item.label}</span>`));
  });
});

describe("the Reviewers column after the merge with T", () => {
  it("shows each reviewer's display name, the initials for someone no longer on the team", async () => {
    const { withDisplayNames } = await import("../lib/submissions/reviewers.ts");
    const { ReviewersCell } = await import("../components/submissions/reviewers-cell.tsx");
    const reviewers = new Map([["t1", [{ id: "a", name: "Jordan Blake" }, { id: "gone", name: "Max Weber" }]]]);
    const named = withDisplayNames(reviewers, displayNamesById([{ id: "a", name: "Jordan Blake", displayName: "Jo" }]));
    const html = renderToStaticMarkup(h("table", null, h("tbody", null, h("tr", null, h(ReviewersCell, { reviewers: named.get("t1") ?? [] })))));
    expect(textOf(html)).toBe("Jo MW");
  });
});

describe("email preview and notices", () => {
  it("renders an in-app preview with the font from this site's paths, whatever host the browser used", async () => {
    const { DEFAULT_EMAIL_SETTINGS } = await import("../lib/mail/email-settings.ts");
    const { IN_APP_PREVIEW, renderTypedEmail } = await import("../lib/mail/typed-email.ts");
    const values = { name: "Ada Lovelace", firstName: "Ada", assessmentTitle: "Library Loans", deadline: "Oct 30, 2026 at 11:59 PM PT", link: "https://127.0.0.1:3217/c/1" };
    const preview = renderTypedEmail("invitation", DEFAULT_EMAIL_SETTINGS, values, IN_APP_PREVIEW).html;
    expect(preview).not.toContain("<img");
    expect(preview).toContain("src:url(/fonts/inter-latin.woff2)");
    expect(preview).not.toMatch(/127\.0\.0\.1:3217\/(fonts|brand)/);
    expect(renderTypedEmail("invitation", DEFAULT_EMAIL_SETTINGS, values).html).toContain("https://127.0.0.1:3217/fonts/inter-latin.woff2");
  });
});
