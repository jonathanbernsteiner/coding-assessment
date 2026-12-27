/** The one Invite dialog's offer (live assessments of open roles), the server's matching refusal, the card's state and the Select's place. */
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { EditorPicker } from "../components/editor-picker.tsx";
import { InviteButton } from "../components/admin/invite/invite-button.tsx";
import { INVITE_TEXT } from "../components/admin/invite/texts.ts";
import { InviteDialog } from "../components/admin/invite-dialog.tsx";
import { placeMenu } from "../components/admin/ui/menu-placement.ts";
import { challengeCards, challengeStateOf } from "../lib/challenges/catalog.ts";
import { inviteChoicesOf, NOT_LIVE_MESSAGES, notLiveReason } from "../lib/challenges/invite-choices.ts";
import { ROLE_SEEDS, type Role } from "../lib/challenges/roles.ts";
import type { Challenge } from "../lib/challenges/schema.ts";
import { starterZipName, starterZipOf } from "../lib/challenges/starter-download.ts";
import { readZipEntries } from "../lib/challenges/zip.ts";
import { addChoice, choicesMatching, isNewChoice, toggleChoice } from "../lib/roles/choices.ts";
import { ROLE_MESSAGES } from "../lib/roles/texts.ts";
import { createRole, deleteRole } from "../lib/roles/service.ts";
import { COPY_MESSAGES, copyChallengeToRole } from "../lib/services/challenge-copy.ts";
import { createChallengeFromUpload, UPLOAD_MESSAGES } from "../lib/services/challenge-upload.ts";
import { createInvite } from "../lib/services/create-invite.ts";
import { starterZip } from "./zip-helpers.ts";
import { SAMPLE } from "./challenge.ts";
import { createTestContext, type TestContext } from "./helpers.ts";

const ROLE = ROLE_SEEDS[0] as Role;
const ARCHIVED_AT = "2026-10-24T00:00:00.000Z";
const draft: Challenge = { ...SAMPLE, id: "draft-one", title: "Draft One", questions: [] };
const archived: Challenge = { ...SAMPLE, id: "old-one", title: "Old One", archivedAt: ARCHIVED_AT };
const other: Challenge = { ...SAMPLE, id: "other-role", title: "Other", role: "Data Engineer" };
const filledRole: Role = { ...ROLE, id: "data-engineer", title: "Data Engineer", isOpen: false };
const textOf = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const noop = () => undefined;

describe("what the Invite dialog offers", () => {
  it("lists only live assessments of open roles, the default first, each with its role", () => {
    expect(inviteChoicesOf([draft, archived, other, SAMPLE], [ROLE, filledRole])).toEqual([{ id: "library-loans", title: "Library Loans", role: "Software Engineer" }]);
    expect(inviteChoicesOf([SAMPLE, other], [ROLE, { ...filledRole, isOpen: true }]).map((choice) => choice.id)).toEqual(["library-loans", "other-role"]);
    expect(inviteChoicesOf([SAMPLE], [{ ...ROLE, isOpen: false }])).toEqual([]);
  });

  it("names why an assessment takes no invites: archived first, then no question", () => {
    expect(notLiveReason(SAMPLE)).toBeNull();
    expect(notLiveReason(draft)).toBe(NOT_LIVE_MESSAGES.noQuestions);
    expect(notLiveReason({ ...draft, archivedAt: ARCHIVED_AT })).toBe(NOT_LIVE_MESSAGES.archived);
  });

  it("says Invite on every button, Invite candidate and Invite in the dialog, the field Assessment with the role under it", () => {
    const button = renderToStaticMarkup(h(InviteButton, { isMailReady: true, challenges: [] }));
    expect(textOf(button)).toBe("Invite");
    const blocked = renderToStaticMarkup(h(InviteButton, { isMailReady: true, challenges: [], blockedReason: NOT_LIVE_MESSAGES.noQuestions }));
    expect(blocked).toMatch(/disabled=""/);
    expect(blocked).toContain(`title="${NOT_LIVE_MESSAGES.noQuestions}"`);
    const choices = [
      { id: "library-loans", title: "Library Loans", role: "Software Engineer" },
      { id: "other-role", title: "Other", role: "Data Engineer" },
    ];
    const dialog = textOf(renderToStaticMarkup(h(InviteDialog, { isMailReady: false, challenges: choices, initialChallengeId: "other-role", onClose: noop })));
    expect(dialog).toContain("Invite candidate");
    expect(dialog).toContain("Assessment Other For the role Data Engineer.");
    expect(dialog).toContain(INVITE_TEXT.mailNotReady);
    expect(dialog).toContain("Cancel Invite");
    const onBoard = textOf(renderToStaticMarkup(h(InviteDialog, { isMailReady: true, challenges: choices, scope: "role", onClose: noop })));
    expect(onBoard).not.toContain("For the role");
  });
});

describe("the server refuses what the dialog leaves out", () => {
  let ctx: TestContext | null = null;
  afterEach(async () => {
    await ctx?.cleanup();
    ctx = null;
  });

  it("refuses an archived assessment and one without questions on the company side, with the page's sentence", async () => {
    const context = await createTestContext();
    ctx = context;
    const company = { ...context.deps, roles: context.roles };
    await context.deps.challenges.create({ ...draft, version: 1 });
    await expect(createInvite(company, { name: "Ada", email: "ada@example.com", challengeId: "draft-one" })).rejects.toThrow(NOT_LIVE_MESSAGES.noQuestions);
    const current = await context.deps.challenges.get("library-loans");
    await context.deps.challenges.save({ ...current, archivedAt: ARCHIVED_AT, version: current.version + 1 }, current.version);
    await expect(createInvite(company, { name: "Ada", email: "ada@example.com" })).rejects.toThrow(NOT_LIVE_MESSAGES.archived);
    expect(await context.deps.invites.listByEmail("ada@example.com")).toEqual([]);
  });
});

describe("assessment cards and the Select's list", () => {
  it("reads Live, Draft or Archived, and writes its counts out", () => {
    expect([SAMPLE, draft, archived].map(challengeStateOf)).toEqual(["live", "draft", "archived"]);
    const [card] = challengeCards([draft], []);
    expect(card).toMatchObject({ status: "Draft", candidates: "0 candidates", questions: "0 questions" });
  });

  it("opens a Select's options under its trigger at the left, above it when the dialog's bottom has no room", () => {
    const viewport = { width: 1400, height: 800 };
    const list = { width: 460, height: 144 };
    expect(placeMenu({ top: 500, left: 470, right: 930, bottom: 540 }, list, viewport, "bottom-start")).toEqual({ top: 544, left: 470 });
    expect(placeMenu({ top: 700, left: 470, right: 930, bottom: 740 }, list, viewport, "bottom-start")).toEqual({ top: 700 - 4 - 144, left: 470 });
  });
});

describe("Download zip", () => {
  it("zips a registered assessment's starter folder under its id, and hands an uploaded one back as stored", async () => {
    const noStore = { getStarter: async () => null };
    const zip = await starterZipOf(SAMPLE, noStore);
    const names = readZipEntries(zip).map((entry) => entry.name);
    expect(names).toContain("library-loans/README.md");
    expect(names).toContain("library-loans/loans/desk.py");
    expect(starterZipName("library-loans")).toBe("library-loans-starter.zip");
    const uploaded = { ...SAMPLE, id: "mine", starterArchive: { key: "starters/mine/starter.zip", bytes: 3, root: "" } };
    expect(await starterZipOf(uploaded, { getStarter: async () => Buffer.from("zip") })).toEqual(Buffer.from("zip"));
    await expect(starterZipOf(uploaded, noStore)).rejects.toThrow(/missing from the artifact store/);
  });
});

describe("the Team and Location pickers", () => {
  it("search in any case, offer a typed value nobody uses yet, and tick in the order picked", () => {
    expect(choicesMatching(["Munich", "Remote", "Berlin"], "  rem ")).toEqual(["Remote"]);
    expect(isNewChoice(["Munich"], " munich ")).toBe(false);
    expect(isNewChoice(["Munich"], "Berlin")).toBe(true);
    expect(isNewChoice(["Munich"], "   ")).toBe(false);
    expect(isNewChoice(["Munich"], "x".repeat(81))).toBe(false);
    expect(toggleChoice(["Munich"], "Remote")).toEqual(["Munich", "Remote"]);
    expect(toggleChoice(["Munich", "Remote"], "munich")).toEqual(["Remote"]);
    expect(addChoice(["Munich"], " Berlin ")).toEqual(["Munich", "Berlin"]);
    expect(addChoice(["Munich"], "MUNICH")).toEqual(["Munich"]);
  });
});

describe("a role made after its assessment, Delete role", () => {
  let ctx: TestContext | null = null;
  afterEach(async () => {
    await ctx?.cleanup();
    ctx = null;
  });
  const roleForm = { title: "Data Engineer", team: "Operations", locations: ["Munich"], employmentType: "full_time" as const };

  it("copies an assessment to a new role without an upload: same starter and questions, its own id, no candidates, and the role's Invite offers it", async () => {
    const context = await createTestContext();
    ctx = context;
    await createRole({ roles: context.roles, now: context.clock.now }, roleForm);
    const deps = { challenges: context.deps.challenges, roles: context.roles, artifacts: context.deps.artifacts, now: context.clock.now };
    const copy = await copyChallengeToRole(deps, "library-loans", { roleTitle: "Data Engineer", title: "Library Loans (Data Engineer)" });
    expect(copy).toMatchObject({ id: "library-loans-data-engineer", role: "Data Engineer", questions: SAMPLE.questions, timeLimitMinutes: SAMPLE.timeLimitMinutes, snapshotState: "pending", archivedAt: null });
    expect(copy.starterArchive?.root).toBe("library-loans/");
    expect(await context.deps.artifacts.getStarter(copy.id)).not.toBeNull();
    expect((await context.deps.challenges.get("library-loans")).role).toBe("Software Engineer");
    expect(inviteChoicesOf(await context.deps.challenges.list(), await context.roles.list()).map((choice) => choice.id)).toContain(copy.id);
    await expect(copyChallengeToRole(deps, "library-loans", { roleTitle: "Software Engineer", title: "Again" })).rejects.toThrow(COPY_MESSAGES.sameRole);
    await expect(copyChallengeToRole(deps, "library-loans", { roleTitle: "Data Engineer", title: "library loans (data engineer)" })).rejects.toThrow(/exists already/);
    await expect(copyChallengeToRole(deps, "library-loans", { roleTitle: "Nobody", title: "X" })).rejects.toThrow(COPY_MESSAGES.role);
  });

  it("uploads to a role made in the app, not only to the seeded ones", async () => {
    const context = await createTestContext();
    ctx = context;
    await createRole({ roles: context.roles, now: context.clock.now }, roleForm);
    const deps = { challenges: context.deps.challenges, roles: context.roles, artifacts: context.deps.artifacts, now: context.clock.now };
    const uploaded = await createChallengeFromUpload(deps, { zip: starterZip("ds-task"), fileName: "ds-task.zip", roleTitle: "Data Engineer" });
    expect(uploaded.role).toBe("Data Engineer");
    await expect(createChallengeFromUpload(deps, { zip: starterZip("x"), fileName: "x.zip", roleTitle: "Nobody" })).rejects.toThrow(UPLOAD_MESSAGES.role);
  });

  it("deletes a role without assessments, keeps one that has any, and never the last one", async () => {
    const context = await createTestContext();
    ctx = context;
    const deps = { roles: context.roles, challenges: context.deps.challenges, now: context.clock.now };
    const made = await createRole(deps, roleForm);
    await expect(deleteRole(deps, ROLE.id, ROLE.version)).rejects.toThrow(ROLE_MESSAGES.hasAssessments);
    await expect(deleteRole(deps, made.id, made.version + 1)).rejects.toThrow("Someone saved this role in the meantime. Reload the page.");
    await deleteRole(deps, made.id, made.version);
    expect((await context.roles.list()).map((role) => role.id)).toEqual([ROLE.id]);
  });
});

describe("the Invite dialog's own sentences", () => {
  it("says under the field what is missing, never the browser's bubble", () => {
    const html = renderToStaticMarkup(h(InviteDialog, { isMailReady: true, challenges: [{ id: "library-loans", title: "Library Loans" }], onClose: noop }));
    expect(html).toMatch(/<form[^>]*noValidate=""/i);
  });
});

describe("the candidate's editor picker with Desktop editors off", () => {
  it("offers the browser alone and shows no connect command", () => {
    const props = { token: "t".repeat(64), openHref: "/c/x/open", source: { packageSpec: "https://app.example/coding-assessment.tgz", server: "https://app.example" }, hasDesktopAccess: false };
    const off = renderToStaticMarkup(h(EditorPicker, { ...props, isBrowserOnly: true }));
    expect(off).not.toContain("Cursor");
    expect(off).not.toContain("not available for this workspace");
    // Nothing to choose: no Editor dropdown with one option, just Open workspace.
    expect(off).toMatch(/^<div class="editor-picker"><form class="start" rel="noopener noreferrer" action="\/c\/x\/open" method="post" target="_blank"><button type="submit" class="button primary start">Open workspace<svg[^>]*>.*<\/svg><\/button><\/form><\/div>$/);
    expect(renderToStaticMarkup(h(EditorPicker, { ...props, isBrowserOnly: true, isLocked: true }))).toContain("disabled");
    const on = renderToStaticMarkup(h(EditorPicker, { ...props, hasDesktopAccess: true }));
    expect(on).toContain("Cursor");
  });
});

describe("role and assessment edge cases", () => {
  it("reads semicolon and tab sheets like comma ones (German Excel's CSV)", async () => {
    const { parseCandidateSheet, separatorOf } = await import("../lib/services/actions/candidate-sheet.ts");
    expect(separatorOf("name;email")).toBe(";");
    expect(separatorOf("name\temail")).toBe("\t");
    expect(separatorOf("name,email")).toBe(",");
    expect(separatorOf("email")).toBe(",");
    const sheet = parseCandidateSheet("name;email\nJane Doe;jane@example.com\n\"Doe; John\";john@example.com");
    expect(sheet.rows.map((row) => [row.name, row.email])).toEqual([["Jane Doe", "jane@example.com"], ["Doe; John", "john@example.com"]]);
  });
});
