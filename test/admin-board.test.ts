/** The role board: statuses, columns, the stale count, the card menu per status, and the page as rendered. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RoleBoard } from "../components/admin/board/role-board.tsx";
import { boardOf } from "../lib/admin/board.ts";
import { withBoardLinks } from "../lib/admin/board-links.ts";
import { isMenuChoice, MENU_CHOICES, menuItemsOf, resendLabelOf } from "../lib/admin/card-menu.ts";
import { CHALLENGE_SEEDS, choicesOf } from "../lib/challenges/registry.ts";
import { reviewIdFor } from "../lib/review/identity.ts";
import { boardWithEveryStatus } from "./board-helpers.ts";
import { createTestContext, type TestContext } from "./helpers.ts";
import { ORIGIN } from "./mail-helpers.ts";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined }) }));

const ROLE = { title: "Software Engineer", locations: ["Remote"], employmentType: "Full Time", team: "Engineering", isOpen: true };
const textOf = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();

describe("company board", () => {
  let ctx: TestContext;
  afterEach(async () => ctx.cleanup());

  it("puts the invited and the started in Not started (the started with the In progress chip), the submitted in Review pending, the decided in Reviewed and the expired in Expired", async () => {
    ctx = await createTestContext();
    const { board, tokens, invites, records } = await boardWithEveryStatus(ctx);
    const columnsOf = (each: typeof board) => each.columns.map((column) => [column.title, column.cards.map((card) => [card.token, card.status.label, card.status.key])]);
    const [notStarted, reviewPending, reviewed, expired] = columnsOf(board);
    // The working and the stale candidate were invited in the same second: their order between them is the store's.
    expect(notStarted).toEqual(["Not started", expect.arrayContaining([[tokens.fresh, "Not started", "invited"], [tokens.stale, "Not started", "invited"], [tokens.working, "In progress", "in_progress"]])]);
    expect([notStarted?.[1]?.length, notStarted?.[1]?.[0]?.[0]]).toEqual([3, tokens.fresh]);
    expect(reviewPending).toEqual(["Review pending", [[tokens.submitted, "Review pending", "video_missing"], [tokens.transcribed, "Review pending", "transcribed"]]]);
    expect(reviewed).toEqual(["Reviewed", []]);
    expect(expired).toEqual(["Expired", [[tokens.expired, "Expired", "expired"]]]);
    const decided = boardOf(invites, records, ctx.clock.now(), ORIGIN, CHALLENGE_SEEDS, false, new Map([[tokens.submitted, "reject"], [tokens.transcribed, "advance"]]));
    expect(columnsOf(decided)[2]).toEqual(["Reviewed", [[tokens.submitted, "Reviewed", "video_missing"], [tokens.transcribed, "Reviewed", "transcribed"]]]);
    expect(decided.columns[2]?.cards.map((card) => [card.status.tone, card.decision])).toEqual([["good", "reject"], ["good", "advance"]]);
  });

  it("offers each status only its menu items, and links cards past the workspace to their review", async () => {
    ctx = await createTestContext();
    const { board, tokens } = await boardWithEveryStatus(ctx);
    const byToken = new Map(board.columns.flatMap((column) => column.cards).map((card) => [card.token, card]));
    const menu = (token: string) => byToken.get(token)?.menu;
    const none = { reopen: false, withdraw: false, forceDelete: false, invite: false };
    expect(menu(tokens.fresh)).toEqual({ ...none, copy: true, resend: true, extend: true, remove: true });
    expect(menu(tokens.working)).toEqual({ ...none, copy: true, resend: false, extend: true, remove: false, withdraw: true, forceDelete: true });
    expect(menu(tokens.submitted)).toEqual({ ...none, copy: false, resend: false, extend: false, remove: false, reopen: true, withdraw: true, forceDelete: true });
    expect(menu(tokens.transcribed)).toEqual({ ...none, copy: false, resend: false, extend: false, remove: false, reopen: true, withdraw: true, forceDelete: true });
    expect(menu(tokens.expired)).toEqual({ ...none, copy: false, resend: false, extend: true, remove: true });
    expect(byToken.get(tokens.submitted)?.reviewHref).toBe(`/r/${reviewIdFor(tokens.submitted)}`);
    expect(byToken.get(tokens.expired)?.reviewHref).toBeNull();
    expect(byToken.get(tokens.fresh)).toMatchObject({ link: `${ORIGIN}/c/${tokens.fresh}`, resendLabel: "Send invitation", emailPreviewHref: `/r/invites/${reviewIdFor(tokens.fresh)}/email` });
  });

  it("explains the extension, from the current deadline or from today", async () => {
    ctx = await createTestContext();
    const { board, tokens } = await boardWithEveryStatus(ctx);
    const byToken = new Map(board.columns.flatMap((column) => column.cards).map((card) => [card.token, card]));
    expect(byToken.get(tokens.stale)?.extend).toMatchObject({
      label: "Extend deadline (+5d)",
      intro: "Grant Ada Lovelace extra time. The deadline is now Nov 5, 2026 at 11:59 PM PT. Extending again replaces that.",
      defaultDays: 5,
      canNotify: true,
    });
    const expired = byToken.get(tokens.expired)?.extend;
    expect(expired?.intro).toBe("Grant Ada Lovelace extra time. Their deadline passed Oct 30, 2026 at 11:59 PM PT, so the days start today.");
    expect(expired?.options[0]).toEqual({ days: 1, deadline: "Nov 1, 2026 at 11:59 PM PT", isPast: false });
    expect(expired?.options).toHaveLength(30);
    expect(byToken.get(tokens.working)?.extend?.canNotify).toBe(false);
    expect(byToken.get(tokens.submitted)?.extend).toBeNull();
  });

  it("lists only the items that apply, in the owner's order, Delete last and red", async () => {
    ctx = await createTestContext();
    const { board, tokens } = await boardWithEveryStatus(ctx);
    const byToken = new Map(board.columns.flatMap((column) => column.cards).map((card) => [card.token, card]));
    const items = (token: string) => {
      const card = byToken.get(token);
      return card === undefined ? [] : menuItemsOf(card).map((item, index, all) => (item.tone === "danger" ? `${item.label} (${all[index + 1]?.tone === "danger" ? "separator" : "red"})` : item.label));
    };
    expect(items(tokens.fresh)).toEqual(["Candidate details", "Copy invite link", "Send invitation", "Extend deadline", "Delete (red)"]);
    expect(items(tokens.stale)).toEqual(["Candidate details", "Copy invite link", "Send invitation", "Extend deadline (+5d)", "Delete (red)"]);
    expect(items(tokens.working)).toEqual(["Candidate details", "Copy invite link", "Extend deadline", "Withdraw (separator)", "Delete (red)"]);
    expect(items(tokens.submitted)).toEqual(["Candidate details", "Reopen walkthrough", "Withdraw (separator)", "Delete (red)"]);
    expect(items(tokens.transcribed)).toEqual(["Candidate details", "Reopen walkthrough", "Withdraw (separator)", "Delete (red)"]);
    expect(items(tokens.expired)).toEqual(["Candidate details", "Extend deadline", "Delete (red)"]);
    const offer = { copy: true, resend: true, extend: false, remove: false, reopen: false, withdraw: false, forceDelete: false, invite: false };
    const emailed = { menu: offer, resendLabel: resendLabelOf("Oct 23, 2026, 9:00 AM PT"), extend: null, isVideoMissing: false, canEmail: true };
    expect(menuItemsOf(emailed).map((item) => item.label)).toEqual(["Candidate details", "Copy invite link", "Resend invitation"]);
    // A reopened window still open: Reopen walkthrough is not offered at all (no greyed items).
    expect(menuItemsOf({ ...emailed, menu: { ...offer, copy: false, resend: false } }).map((item) => item.id)).toEqual(["details"]);
    // Reopen walkthrough names the email its dialog sends, only while email is set up.
    const reopenable = { ...emailed, menu: { ...offer, copy: false, resend: false, reopen: true } };
    expect(menuItemsOf({ ...reopenable, isVideoMissing: true }).find((item) => item.id === "reopen")?.hint).toBe("Sends the missing-video email");
    expect(menuItemsOf(reopenable).find((item) => item.id === "reopen")?.hint).toBe("Sends the re-record email");
    expect(menuItemsOf({ ...reopenable, canEmail: false }).find((item) => item.id === "reopen")?.hint).toBeUndefined();
    expect(MENU_CHOICES.every(isMenuChoice)).toBe(true);
    expect([isMenuChoice("review"), isMenuChoice("feedback"), isMenuChoice("missing_video")]).toEqual([false, false, false]);
  });

  it("renders the role title with its chips, Invite, search, Filter and the columns with their cards, no purpose line", async () => {
    ctx = await createTestContext();
    const { board } = await boardWithEveryStatus(ctx);
    const props = { role: ROLE, rolesHref: "/r/roles", rolePath: "/r/roles/software-engineer", board: withBoardLinks(board, "software-engineer"), isMailReady: false, challenges: choicesOf(CHALLENGE_SEEDS), filterChallenges: [{ value: "library-loans", label: "Library Loans" }] };
    const html = renderToStaticMarkup(createElement(RoleBoard, props));
    const text = textOf(html);
    // The line explaining the board is cut.
    expect(text).toMatch(/^Roles Software Engineer Invite Bulk upload Software Engineer Remote Full Time Engineering Filter Not started 3/);
    expect(text).not.toContain("Email sending is not set up yet");
    expect(html).toContain('<h1>Software Engineer</h1>');
    expect(html).toContain('href="/r/roles/software-engineer/settings"');
    expect(text).toContain("Not started 3 View all Ada Lovelace Library Loans Not started");
    expect(text).toContain("Ada Lovelace Library Loans In progress");
    expect(text).toContain("Review pending 2 View all Ada Lovelace Library Loans Review pending Ada Lovelace Library Loans Review pending Reviewed 0 View all No candidates in this column.");
    expect(text).toContain("Expired 1 View all Ada Lovelace Library Loans Expired");
    expect(html).toContain('placeholder="Find a candidate"');
    // View all keeps the board's role.
    expect(html).toContain('href="/r/submissions?role=software-engineer&amp;status=not_started%2Cin_progress"');
    expect(html).toContain('href="/r/submissions?role=software-engineer&amp;status=review_pending"');
    expect(html).toContain('href="/r/submissions?role=software-engineer&amp;status=reviewed"');
    expect(html).toContain('href="/r/submissions?role=software-engineer&amp;status=expired"');
    // A card past the workspace opens its review with the board as the list it came from.
    expect(html).toContain("?from=role%3Dsoftware-engineer&amp;back=%2Fr%2Froles%2Fsoftware-engineer");
    expect(html.match(/aria-label="Actions for Ada Lovelace"/g)).toHaveLength(6);
    // No dialog is open; a card that cannot open a review opens Candidate details from its name (and anywhere on it).
    expect(html).not.toContain('role="dialog"');
    expect(html.match(/aria-label="Candidate details of Ada Lovelace"/g)).toHaveLength(4);
  });

  it("shows No candidates in this column. in an empty column", async () => {
    ctx = await createTestContext();
    const props = { role: ROLE, rolesHref: "/r/roles", rolePath: "/r/roles/x", board: withBoardLinks(boardOf([], [], ctx.clock.now(), ORIGIN), "x"), isMailReady: true, challenges: choicesOf(CHALLENGE_SEEDS), filterChallenges: [] };
    const text = textOf(renderToStaticMarkup(createElement(RoleBoard, props)));
    expect(text).toContain("Not started 0 View all No candidates in this column. Review pending 0 View all No candidates in this column. Reviewed 0 View all No candidates in this column. Expired 0 View all No candidates in this column.");
    expect(text).not.toContain("Email sending is not set up yet");
  });
});
