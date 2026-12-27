/** The shell: the pure helpers and the components rendered to HTML. */
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RoleHeader } from "../components/admin/board/role-header.tsx";
import { BulkUploadDialog } from "../components/admin/candidate-actions/bulk-upload-dialog.tsx";
import { ExtendDialog } from "../components/admin/extend-dialog.tsx";
import { InviteDialog } from "../components/admin/invite-dialog.tsx";
import { INVITE_TEXT } from "../components/admin/invite/texts.ts";
import { BOARD_TEXT } from "../components/admin/texts.ts";
import { SetupForm } from "../components/team/setup-form.tsx";
import { challengeTitleLengthIssue } from "../lib/challenges/schema.ts";
import { parseExtensionDays } from "../lib/invite/extension-days.ts";
import { roleTitleLengthIssue } from "../lib/roles/schema.ts";
import { ROLE_MESSAGES } from "../lib/roles/texts.ts";
import type { CandidateCard } from "../lib/admin/board.ts";

const noop = () => {};
const role = { title: "Software Engineer", locations: ["Munich"], employmentType: "Full Time", team: "Engineering" };

describe("parseExtensionDays", () => {
  it("takes whole days from 1 to 30 and nothing else", () => {
    expect(parseExtensionDays("3")).toBe(3);
    expect(parseExtensionDays(" 30 ")).toBe(30);
    expect(parseExtensionDays("1")).toBe(1);
    for (const raw of ["0", "31", "", "  ", "-2", "2.5", "abc", "1e1"]) expect(parseExtensionDays(raw)).toBeNull();
  });
});

describe("title length issues", () => {
  it("say the limit only once the title is past it", () => {
    expect(roleTitleLengthIssue("a".repeat(80))).toBeNull();
    expect(roleTitleLengthIssue(`  ${"a".repeat(80)}  `)).toBeNull();
    expect(roleTitleLengthIssue("a".repeat(81))).toBe("Keep the title under 80 characters.");
    expect(challengeTitleLengthIssue("Library Loans")).toBeNull();
    expect(challengeTitleLengthIssue("b".repeat(81))).toBe("Keep the title under 80 characters.");
  });
});

describe("RoleHeader", () => {
  it("offers Invite and Bulk upload on an open role and switches both off, with the reason, on a filled one", () => {
    const open = renderToStaticMarkup(h(RoleHeader, { role: { ...role, isOpen: true }, rolesHref: "/r/roles", settingsHref: "/r/roles/x/settings", onInvite: noop, onBulkUpload: noop }));
    expect(open).not.toContain("disabled");
    expect(open).toContain('href="/r/roles/x/settings"');
    const filled = renderToStaticMarkup(h(RoleHeader, { role: { ...role, isOpen: false }, rolesHref: "/r/roles", settingsHref: "/r/roles/x/settings", onInvite: noop, onBulkUpload: noop }));
    expect(filled.match(/disabled=""/g)).toHaveLength(2);
    expect(filled.match(new RegExp(`title="${ROLE_MESSAGES.closed}"`, "g"))).toHaveLength(2);
  });
});

describe("Invite and Bulk upload without a live challenge", () => {
  it("say why, link to Challenges and keep the submit off", () => {
    const invite = renderToStaticMarkup(h(InviteDialog, { isMailReady: true, challenges: [], onClose: noop }));
    expect(invite).toContain(INVITE_TEXT.noChallenge);
    expect(invite).toContain('href="/r/assessments"');
    expect(invite).toMatch(/<button type="submit"[^>]*disabled=""/);
    const upload = renderToStaticMarkup(h(BulkUploadDialog, { challenges: [], onUploaded: noop, onClose: noop }));
    expect(upload).toContain(INVITE_TEXT.noRoleChallenge);
    expect(upload).toMatch(/<button type="submit"[^>]*disabled=""/);
    const withOne = renderToStaticMarkup(h(InviteDialog, { isMailReady: true, challenges: [{ id: "library-loans", title: "Library Loans" }], onClose: noop }));
    expect(withOne).not.toContain(INVITE_TEXT.noChallenge);
    expect(withOne).not.toMatch(/<button type="submit"[^>]*disabled=""/);
  });
});

describe("ExtendDialog", () => {
  it("starts on the default days with the new deadline shown and the button armed", () => {
    // The dialog reads the card's token alone; the rest of the card is not needed here.
    const card = { token: "t".repeat(64) } as unknown as CandidateCard;
    const extend = { label: "Extend deadline", intro: "Grant extra time.", defaultDays: 3, canNotify: true, options: [{ days: 3, deadline: "Nov 4, 2026", isPast: false }] };
    const html = renderToStaticMarkup(h(ExtendDialog, { card, extend, isMailReady: true, onDone: noop, onClose: noop }));
    expect(html).toContain('value="3"');
    expect(html).toContain(BOARD_TEXT.newDeadline("Nov 4, 2026"));
    expect(html).not.toContain(BOARD_TEXT.daysRange(1, 30));
    expect(html).toContain("Extend by 3d &amp; notify");
  });
});

describe("SetupForm", () => {
  it("renders both password boxes as controlled fields so a refused try keeps them", () => {
    const html = renderToStaticMarkup(h(SetupForm, { action: async () => ({ error: null }), name: "Ada", email: "ada@example.com", purpose: "setup" }));
    expect(html.match(/type="password"[^>]*value=""/g)).toHaveLength(2);
  });
});
