/** Add candidates from a file: the sheet rules, the Awaiting invite rows, and Invite all. */
import { afterEach, describe, expect, it } from "vitest";
import { boardOf } from "../lib/admin/board.ts";
import { ADMIN_MESSAGES } from "../lib/admin/errors.ts";
import { listedInvites } from "../lib/admin/find.ts";
import { eventsBetween } from "../lib/history/derive.ts";
import { ALL_INVITE_STATUSES } from "../lib/invite/stage.ts";
import { bulkUpload, inviteUploaded } from "../lib/services/actions/bulk-upload.ts";
import { parseCandidateSheet, SHEET_MESSAGES, splitCells } from "../lib/services/actions/candidate-sheet.ts";
import { findInvite } from "../lib/services/common.ts";
import { createTestContext, type TestContext } from "./helpers.ts";
import { adminDepsOf, createMemoryMailer, ORIGIN } from "./mail-helpers.ts";

const DAY_MS = 86_400_000;
const form = (sheet: string, section = "") => ({ challengeId: "library-loans", section, sheet });

describe("the candidate sheet", () => {
  it("reads CSV and TSV with a header row, email required, name optional", () => {
    expect(parseCandidateSheet("name,email\nJane,jane@x.com\n,Bob@X.com\n").rows).toEqual([
      { name: "Jane", email: "jane@x.com" },
      { name: "bob", email: "bob@x.com" },
    ]);
    expect(parseCandidateSheet("Email\tFull name\njane@x.com\tJane Doe").rows).toEqual([{ name: "Jane Doe", email: "jane@x.com" }]);
    expect(splitCells('"Doe, Jane","jane@x.com"', ",")).toEqual(["Doe, Jane", "jane@x.com"]);
    expect(splitCells('"She said ""hi""",a', ",")).toEqual(['She said "hi"', "a"]);
  });

  it("names what it skipped: no header, no email column, a bad email, a repeated one", () => {
    expect(parseCandidateSheet("")).toEqual({ rows: [], problems: [SHEET_MESSAGES.noHeader] });
    expect(parseCandidateSheet("name,phone\nJane,1")).toEqual({ rows: [], problems: [SHEET_MESSAGES.noEmailColumn] });
    const parsed = parseCandidateSheet("name,email\nJane,not-an-email\nJane,jane@x.com\nJane again,jane@x.com");
    expect(parsed.rows).toEqual([{ name: "Jane", email: "jane@x.com" }]);
    expect(parsed.problems).toEqual([SHEET_MESSAGES.badEmail(2, "not-an-email"), SHEET_MESSAGES.repeated(4, "jane@x.com")]);
  });
});

describe("Add candidates from a file and Invite all", () => {
  let ctx: TestContext;
  afterEach(async () => ctx.cleanup());

  it("stores uploaded rows apart from the board, without email or a working link, and skips emails already on the challenge", async () => {
    ctx = await createTestContext();
    const existing = await ctx.newInvite();
    const outcome = await bulkUpload(adminDepsOf(ctx, null), form(`name,email\nJane,jane@x.com\nAda,${existing.email}`, "Fall referrals"));
    expect(outcome.added.map((invite) => [invite.name, invite.state.status, invite.source, invite.section])).toEqual([["Jane", "uploaded", "upload", "Fall referrals"]]);
    expect(outcome.skipped).toEqual([existing.email]);
    const jane = outcome.added[0];
    if (jane === undefined) throw new Error("no row");
    expect(await findInvite(ctx.deps, jane.token)).toBeNull();
    expect((await listedInvites(ctx.deps.invites)).map((invite) => invite.token)).toEqual([existing.token]);
    const all = await ctx.deps.invites.listByStatus(ALL_INVITE_STATUSES);
    const board = boardOf(all, [], ctx.clock.now(), ORIGIN);
    expect(board.columns.map((column) => column.cards.length)).toEqual([1, 0, 0, 0]);
    expect(board.awaiting.map((card) => [card.name, card.status.label, card.status.key, card.source])).toEqual([["Jane", "Not started", "uploaded", "Bulk upload"]]);
    expect(eventsBetween(null, jane, null).map((event) => event.type)).toEqual(["uploaded"]);
    await expect(bulkUpload(adminDepsOf(ctx, null), form("name,email\nJane,nope"))).rejects.toThrow(SHEET_MESSAGES.badEmail(2, "nope"));
  });

  it("Invite all makes them Invited from today with the email, and logs the invite then", async () => {
    ctx = await createTestContext();
    const { mailer, sent } = createMemoryMailer();
    const { added } = await bulkUpload(adminDepsOf(ctx, null), form("email\njane@x.com\nbob@x.com"));
    ctx.clock.advance(2 * DAY_MS);
    const outcome = await inviteUploaded(adminDepsOf(ctx, mailer), added.map((invite) => invite.token), ORIGIN);
    expect(outcome).toEqual({ invited: 2, emailed: 2 });
    expect(sent).toHaveLength(2);
    const jane = await ctx.deps.invites.findByToken(added[0]?.token ?? "");
    expect(jane).toMatchObject({ state: { status: "invited" }, createdAt: ctx.clock.now().toISOString(), deadline: "2026-11-02T07:59:59.000Z", emailedAt: ctx.clock.now().toISOString() });
    expect(jane && eventsBetween(added[0] ?? null, jane, null).map((event) => event.type)).toEqual(["invited", "email_sent"]);
    expect(await findInvite(ctx.deps, jane?.token ?? "")).not.toBeNull();
    await expect(inviteUploaded(adminDepsOf(ctx, null), [jane?.token ?? ""], ORIGIN)).resolves.toEqual({ invited: 0, emailed: 0 });
    expect(ADMIN_MESSAGES.notUploaded).toBeDefined();
  });
});
