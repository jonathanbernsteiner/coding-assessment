/** The role config, the role board's search and Filter, and the dashboard's recent submissions. */
import { afterEach, describe, expect, it } from "vitest";
import { boardOf } from "../lib/admin/board.ts";
import { type BoardFilter, boardFilterOf, cardMatches, filterColumns, filterGroupsOf } from "../lib/admin/board-filter.ts";
import { dashboardOf, RECENT_SUBMISSIONS_LIMIT } from "../lib/admin/dashboard.ts";
import { invitesOfRole, roleChallengeOptions } from "../lib/admin/role-board.ts";
import { CHALLENGE_SEEDS } from "../lib/challenges/registry.ts";
import { challengesOfRole, parseSeedRoles, rolePath, ROLE_SEEDS, roleSettingsPath, roleViewOf } from "../lib/challenges/roles.ts";
import { createInvite } from "../lib/services/create-invite.ts";
import { reviewIdFor } from "../lib/review/identity.ts";
import { boardWithEveryStatus, DAY_MS } from "./board-helpers.ts";
import { createTestContext, type TestContext } from "./helpers.ts";
import { ORIGIN } from "./mail-helpers.ts";
import { submittedInvite } from "./transcription-helpers.ts";

const NO_FILTER: BoardFilter = { search: "", challengeIds: [], statuses: [] };

const SEED = { id: "software-engineer", title: "Software Engineer", location: "Remote", locations: ["Remote"], employmentType: "full_time" as const, team: "Engineering" };
const ROLE = { ...SEED, isOpen: true, createdAt: "2026-10-24T00:00:00.000Z", updatedAt: "2026-10-24T00:00:00.000Z", version: 1 };

describe("role config", () => {
  it("gives the library-loans role its title, Remote, Full Time, Engineering", () => {
    expect(ROLE_SEEDS).toEqual([ROLE]);
    const role = roleViewOf(ROLE);
    expect(role.employmentType).toBe("Full Time");
    expect([...role.locations, role.employmentType, role.team]).toEqual(["Remote", "Full Time", "Engineering"]);
    expect(rolePath(role.id)).toBe("/r/roles/software-engineer");
    expect(roleSettingsPath(role.id)).toBe("/r/roles/software-engineer/settings");
    expect(challengesOfRole(role, CHALLENGE_SEEDS).map((challenge) => challenge.id)).toEqual(["library-loans"]);
    expect(roleChallengeOptions(role, CHALLENGE_SEEDS)).toEqual([{ value: "library-loans", label: "Library Loans" }]);
  });

  it("refuses a broken entry, a repeated role and a challenge whose role is not listed", () => {
    expect(() => parseSeedRoles([{ ...SEED, team: "" }], CHALLENGE_SEEDS)).toThrow(/roles.json is invalid: 0.team/);
    expect(() => parseSeedRoles([{ ...SEED, extra: 1 }], CHALLENGE_SEEDS)).toThrow(/roles.json is invalid/);
    expect(() => parseSeedRoles([{ ...SEED, employmentType: "Full Time" }], CHALLENGE_SEEDS)).toThrow(/roles.json is invalid: 0.employmentType/);
    expect(() => parseSeedRoles([SEED, { ...SEED, id: "other" }], CHALLENGE_SEEDS)).toThrow(/lists "Software Engineer" twice/);
    expect(() => parseSeedRoles([{ ...SEED, title: "Designer" }], CHALLENGE_SEEDS)).toThrow(/names the role "Software Engineer", which challenges\/roles.json does not list/);
    expect(() => parseSeedRoles([], CHALLENGE_SEEDS)).toThrow(/roles.json is invalid/);
  });
});

describe("role board search and Filter", () => {
  let ctx: TestContext;
  afterEach(async () => ctx.cleanup());

  it("finds candidates by any part of the name or email, ignoring case", async () => {
    ctx = await createTestContext();
    await createInvite(ctx.deps, { name: "Grace Hopper", email: "grace@navy.example" });
    await createInvite(ctx.deps, { name: "Alan Turing", email: "alan@bletchley.example" });
    const invites = await ctx.deps.invites.listByStatus(["invited"]);
    const { columns } = boardOf(invites, [], ctx.clock.now(), ORIGIN);
    const names = (search: string) => filterColumns(columns, { ...NO_FILTER, search }).flatMap((column) => column.cards.map((card) => card.name));
    expect(names("")).toHaveLength(2);
    expect(names("  hopper ")).toEqual(["Grace Hopper"]);
    expect(names("BLETCHLEY")).toEqual(["Alan Turing"]);
    expect(names("nobody")).toEqual([]);
  });

  it("filters by ticked challenges and statuses, hides the withdrawn until ticked, and keeps every column with its new count", async () => {
    ctx = await createTestContext();
    const { invites, records, tokens } = await boardWithEveryStatus(ctx);
    const { columns } = boardOf(invites, records, ctx.clock.now(), ORIGIN, CHALLENGE_SEEDS, false, new Map([[tokens.transcribed, "advance"]]));
    const counts = (filter: BoardFilter) => filterColumns(columns, filter).map((column) => column.cards.length);
    expect(counts(NO_FILTER)).toEqual([3, 1, 1, 1]);
    expect(counts({ ...NO_FILTER, statuses: ["expired"] })).toEqual([0, 0, 0, 1]);
    expect(counts({ ...NO_FILTER, statuses: ["not_started"] })).toEqual([2, 0, 0, 0]);
    expect(counts({ ...NO_FILTER, statuses: ["in_progress", "reviewed"] })).toEqual([1, 0, 1, 0]);
    expect(counts({ ...NO_FILTER, challengeIds: ["library-loans"] })).toEqual(counts(NO_FILTER));
    expect(counts({ ...NO_FILTER, challengeIds: ["other"] })).toEqual([0, 0, 0, 0]);
    const transcribed = columns[2]?.cards.find((card) => card.token === tokens.transcribed);
    expect(transcribed?.decision).toBe("advance");
    expect(transcribed && cardMatches(transcribed, { search: "ada", challengeIds: ["library-loans"], statuses: ["reviewed"] })).toBe(true);
  });

  it("offers the role's assessments, then only the statuses on the board as the chips say them, Withdrawn last", () => {
    const statuses = [{ key: "expired", chip: "expired" }, { key: "in_progress", chip: "in_progress" }, { key: "withdrawn", chip: "review_pending" }, { key: "invited", chip: "in_progress" }] as const;
    const groups = filterGroupsOf([{ value: "library-loans", label: "Library Loans" }], statuses);
    expect(groups.map((group) => [group.id, group.label, group.options.map((option) => option.label)])).toEqual([
      ["challenge", "Assessment", ["Library Loans"]],
      ["status", "Status", ["In progress", "Expired", "Withdrawn"]],
    ]);
    expect(filterGroupsOf([], [])[1]?.options).toEqual([]);
  });

  it("reads the search box and the ticks into one filter", () => {
    const selection = { challenge: ["library-loans"], status: ["not_started", "withdrawn"] };
    expect(boardFilterOf("ada", selection)).toEqual({ search: "ada", challengeIds: ["library-loans"], statuses: ["not_started", "withdrawn"] });
    expect(boardFilterOf("", {})).toEqual(NO_FILTER);
  });
});

describe("dashboard", () => {
  let ctx: TestContext;
  afterEach(async () => ctx.cleanup());

  it("lists what waits for a review, newest first with the assessment and review link, never a reviewed one, and counts them", async () => {
    ctx = await createTestContext();
    const { invites, tokens } = await boardWithEveryStatus(ctx);
    const role = roleViewOf(ROLE);
    expect(invitesOfRole(invites, role, CHALLENGE_SEEDS)).toHaveLength(invites.length);
    expect(dashboardOf({ invites, now: ctx.clock.now() }).reviewPending).toBe(2);
    const { recent, reviewPending } = dashboardOf({ invites, now: ctx.clock.now(), decisions: new Map([[tokens.transcribed, "advance"]]) });
    expect(reviewPending).toBe(1);
    expect(recent).toEqual([{ reviewId: reviewIdFor(tokens.submitted), name: "Ada Lovelace", assessment: "Library Loans", submittedAt: "Oct 23, 2026", href: `/r/${reviewIdFor(tokens.submitted)}?back=%2Fr%2Fdashboard` }]);
  });

  it("shows at most the five newest submissions", async () => {
    ctx = await createTestContext();
    for (let index = 0; index < RECENT_SUBMISSIONS_LIMIT + 2; index += 1) {
      await submittedInvite(ctx, 0);
      ctx.clock.advance(DAY_MS / 24);
    }
    const invites = await ctx.deps.invites.listByStatus(["submitted"]);
    const { recent, reviewPending } = dashboardOf({ invites, now: ctx.clock.now() });
    expect(recent).toHaveLength(RECENT_SUBMISSIONS_LIMIT);
    expect(reviewPending).toBe(RECENT_SUBMISSIONS_LIMIT + 2);
  });
});
