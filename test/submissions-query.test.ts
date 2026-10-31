/** The Submissions table: reading the URL, search, filters (assessment, role, status, decision, date, reviewer), the status tiles, sort by date and pages of 50. */
import { describe, expect, it } from "vitest";
import { type ListStatus, type StatusView, statusViewOfFine } from "../lib/admin/list-status.ts";
import type { BoardStatus } from "../lib/admin/status.ts";
import { boardReviewLinkOf, DEFAULT_QUERY, isFiltered, PAGE_SIZE, reviewLinkOf, type StatusFilter, SUBMISSIONS_PATH, submissionsExportHref, type SubmissionsQuery, submissionsHref } from "../lib/submissions/params.ts";
import { listSortHref, SUBMISSIONS_LOCATION } from "../lib/submissions/location.ts";
import { listQueryOf, matchingSubmissions, parseSubmissionsQuery, querySubmissions } from "../lib/submissions/query.ts";
import type { SubmissionListRow } from "../lib/submissions/row.ts";
import { type Tile, TILE_STATUSES, tileCounts, tileOfStatus } from "../lib/submissions/tiles.ts";

const NOW = new Date("2026-10-23T16:00:00.000Z");
const DAY_MS = 86_400_000;

/** The row menu's card; the query never reads it. */
const CARD = {} as SubmissionListRow["actions"];
const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY_MS).toISOString();
/** The bucket a fine state lands in without a decision. */
function defaultList(fine: BoardStatus): ListStatus {
  if (fine === "video_missing" || fine === "submitted" || fine === "transcribed") return "review_pending";
  return fine === "expired" ? "expired" : "not_started";
}
/** A status view out of its fine state and bucket alone; the query reads nothing else of it. */
const view = (fine: BoardStatus, list: ListStatus = defaultList(fine)): StatusView => statusViewOfFine(fine, list);

function row(index: number, overrides: Partial<SubmissionListRow> = {}): SubmissionListRow {
  const at = daysAgo(index);
  return {
    reviewId: index.toString(16).padStart(24, "0"),
    name: `Candidate ${index}`,
    email: `candidate${index}@example.com`,
    challengeId: "library-loans",
    challengeTitle: "Library Loans",
    roleTitle: "Software Engineer",
    roleId: "software-engineer",
    status: view("submitted"),
    source: "Email invite",
    invitedAt: at,
    deadline: daysAgo(index - 7),
    startedAt: at,
    submittedAt: at,
    activityAt: at,
    timeUsedMs: 1_000,
    timeLimitMs: 1_800_000,
    reviewHref: `/r/${index}`,
    reviewers: [],
    decision: "pending",
    actions: CARD,
    hasSubmission: true,
    ...overrides,
  };
}

const query = (overrides: Partial<SubmissionsQuery> = {}): SubmissionsQuery => ({ ...DEFAULT_QUERY, ...overrides });
const names = (rows: readonly SubmissionListRow[]) => rows.map((each) => each.name);

describe("reading the URL", () => {
  it("defaults to every submission, newest first, page 1", () => {
    expect(parseSubmissionsQuery({})).toEqual({ q: "", challenge: [], role: [], status: [], decision: [], reviewer: [], date: "any", flag: null, sort: "submitted", dir: "desc", page: 1 });
  });

  it("reads each parameter, trims the search and takes the first of a repeated one", () => {
    const parsed = parseSubmissionsQuery({ q: "  ada  ", status: ["expired,in_progress", "withdrawn"], decision: "advance,pending", challenge: "library-loans", role: "software-engineer", reviewer: "member-1", date: "30d", flag: "stale_5d", sort: "candidate", dir: "asc", page: "3" });
    expect(parsed).toEqual({ q: "ada", challenge: ["library-loans"], role: ["software-engineer"], status: ["expired", "in_progress"], decision: ["advance", "pending"], reviewer: ["member-1"], date: "30d", flag: "stale_5d", sort: "candidate", dir: "asc", page: 3 });
  });

  it("keeps the known ticked values, each once, and drops the rest", () => {
    expect(parseSubmissionsQuery({ status: "reviewed,invited,reviewed, expired,,submitted" }).status).toEqual(["reviewed", "expired"]);
    expect(parseSubmissionsQuery({ role: "Not A Slug,software-engineer" }).role).toEqual(["software-engineer"]);
    expect(parseSubmissionsQuery({ reviewer: `member-1,,${"x".repeat(201)}` }).reviewer).toEqual(["member-1"]);
    expect(parseSubmissionsQuery({ challenge: "Not A Slug,library-loans" }).challenge).toEqual(["library-loans"]);
    expect(parseSubmissionsQuery({ decision: "maybe,reject" }).decision).toEqual(["reject"]);
  });

  it("falls back to the default for anything it cannot read", () => {
    const parsed = parseSubmissionsQuery({ q: "x".repeat(201), status: "invited", decision: "maybe", challenge: "Not A Slug", role: "Nope!", date: "1y", tile: "controlled", flag: "late", sort: "oldest", dir: "up", page: "-2" });
    expect(parsed).toEqual(DEFAULT_QUERY);
    expect(parseSubmissionsQuery({ page: "abc" }).page).toBe(1);
    expect(parseSubmissionsQuery({ page: "2.5" }).page).toBe(1);
  });

  it("writes only what differs from the defaults back into the link", () => {
    expect(submissionsHref(DEFAULT_QUERY)).toBe(SUBMISSIONS_PATH);
    expect(submissionsHref(query({ q: "ada lovelace", status: ["in_progress", "expired"], page: 2 }))).toBe(`${SUBMISSIONS_PATH}?q=ada+lovelace&status=in_progress%2Cexpired&page=2`);
    const roundTrip = query({ q: "grace", status: ["review_pending"], decision: ["advance", "pending"], challenge: ["library-loans"], role: ["software-engineer"], reviewer: ["member-1"], sort: "decision", dir: "asc", date: "7d", flag: "deadline_24h", page: 3 });
    expect(parseSubmissionsQuery(Object.fromEntries(new URL(submissionsHref(roundTrip), "https://x.test").searchParams))).toEqual(roundTrip);
  });

  it("reads an older link's tile as its Status ticks, unless Status is ticked already", () => {
    expect(parseSubmissionsQuery({ tile: "not_started" }).status).toEqual(["not_started", "in_progress"]);
    expect(parseSubmissionsQuery({ tile: "reviewed", status: "expired" }).status).toEqual(["expired"]);
    expect(parseSubmissionsQuery({ tile: "controlled" }).status).toEqual([]);
  });

  it("counts search, filters and a tile as filtering, not sort or page", () => {
    expect(isFiltered(DEFAULT_QUERY)).toBe(false);
    expect(isFiltered(query({ sort: "status", dir: "asc", page: 4 }))).toBe(false);
    expect(isFiltered(query({ flag: "stale_5d" }))).toBe(true);
    expect(isFiltered(query({ q: "ada" }))).toBe(true);
    expect(isFiltered(query({ status: ["expired"] }))).toBe(true);
    expect(isFiltered(query({ challenge: ["library-loans"] }))).toBe(true);
    expect(isFiltered(query({ decision: ["pending"] }))).toBe(true);
    expect(isFiltered(query({ date: "90d" }))).toBe(true);
    expect(isFiltered(query({ role: ["software-engineer"] }))).toBe(true);
    expect(isFiltered(query({ reviewer: ["member-1"] }))).toBe(true);
  });
});

describe("search and filters", () => {
  const rows = [
    row(1, { name: "Ada Lovelace", email: "ada@example.com", status: view("transcribed") }),
    row(2, { name: "Grace Hopper", email: "grace@navy.example", status: view("video_missing") }),
    row(10, { name: "Alan Turing", email: "alan@example.com", status: view("in_progress"), submittedAt: null }),
    row(40, { name: "Edsger Dijkstra", email: "ewd@example.com", status: view("expired"), startedAt: null, submittedAt: null, reviewHref: null }),
    row(3, { name: "Barbara Liskov", email: "liskov@example.com", challengeId: "other", challengeTitle: "Other" }),
    row(5, { name: "Wilhelm Withdrawn", email: "withdrawn@example.com", status: view("withdrawn") }),
  ];

  it("searches name and email, ignoring case", () => {
    expect(names(querySubmissions(rows, query({ q: "ADA" }), NOW).rows)).toEqual(["Ada Lovelace"]);
    expect(names(querySubmissions(rows, query({ q: "navy" }), NOW).rows)).toEqual(["Grace Hopper"]);
    expect(names(querySubmissions(rows, query({ q: "example.com" }), NOW).rows)).toEqual(["Ada Lovelace", "Barbara Liskov", "Alan Turing", "Edsger Dijkstra"]);
  });

  it.each<[StatusFilter, string[]]>([
    ["review_pending", ["Ada Lovelace", "Grace Hopper", "Barbara Liskov"]],
    ["in_progress", ["Alan Turing"]],
    ["expired", ["Edsger Dijkstra"]],
    ["withdrawn", ["Wilhelm Withdrawn"]],
  ])("filters by what the chip says: %s", (status, expected) => {
    expect(names(querySubmissions(rows, query({ status: [status] }), NOW).rows)).toEqual(expected);
  });

  it("hides the withdrawn until their filter is ticked, and lets every ticked state through", () => {
    expect(names(querySubmissions(rows, DEFAULT_QUERY, NOW).rows)).not.toContain("Wilhelm Withdrawn");
    expect(names(querySubmissions(rows, query({ status: ["expired", "withdrawn"] }), NOW).rows)).toEqual(["Wilhelm Withdrawn", "Edsger Dijkstra"]);
    expect(querySubmissions(rows, query({ status: ["withdrawn"] }), NOW).counts.all).toBe(5);
  });

  it("filters by decision, with Pending as the default of every row without one", () => {
    const decided = [row(1, { name: "Advanced", decision: "advance" }), row(2, { name: "Rejected", decision: "reject" }), row(4, { name: "Open" })];
    expect(names(querySubmissions(decided, query({ decision: ["advance"] }), NOW).rows)).toEqual(["Advanced"]);
    expect(names(querySubmissions(decided, query({ decision: ["reject", "pending"] }), NOW).rows)).toEqual(["Rejected", "Open"]);
    expect(names(querySubmissions(decided, query({ decision: ["reject"], status: ["expired"] }), NOW).rows)).toEqual([]);
  });

  describe("the status tiles", () => {
    const tiled = [
      row(1, { name: "Open transcribed", status: view("transcribed") }),
      row(2, { name: "Open submitted", status: view("submitted") }),
      row(3, { name: "Advanced", status: view("submitted", "reviewed"), decision: "advance" }),
      row(4, { name: "Rejected video", status: view("video_missing", "reviewed"), decision: "reject" }),
      row(5, { name: "Video", status: view("video_missing") }),
      row(6, { name: "Working", status: view("in_progress"), submittedAt: null, hasSubmission: false }),
      row(7, { name: "Lapsed", status: view("expired"), startedAt: null, submittedAt: null, reviewHref: null, hasSubmission: false }),
      row(8, { name: "Fresh", status: view("invited"), startedAt: null, submittedAt: null, reviewHref: null, hasSubmission: false }),
      row(9, { name: "Gone", status: view("withdrawn"), hasSubmission: false }),
    ];

    const tile = (name: Tile) => query({ status: TILE_STATUSES[name] });

    it("counts All, Not started (In progress included), Review pending, Reviewed and Expired over what the other filters let through (the hidden withdrawn left out), whatever Status is ticked", () => {
      const counts = { all: 8, not_started: 2, review_pending: 3, reviewed: 2, expired: 1 };
      expect(tileCounts(tiled.filter((each) => each.status.key !== "withdrawn"))).toEqual(counts);
      expect(querySubmissions(tiled, query({ status: ["expired"] }), NOW).counts).toEqual(counts);
      // With a search on, the tiles say what their click would list.
      expect(querySubmissions(tiled, query({ q: "Open", status: ["expired"] }), NOW).counts).toEqual({ all: 2, not_started: 0, review_pending: 2, reviewed: 0, expired: 0 });
    });

    it("lets only submissions through a Decision tick: Pending is submitted without a decision, never a candidate who did not submit", () => {
      expect(names(querySubmissions(tiled, query({ decision: ["pending"] }), NOW).rows)).toEqual(["Open transcribed", "Open submitted", "Video"]);
      expect(names(querySubmissions(tiled, query({ sort: "decision", dir: "desc" }), NOW).rows).slice(-3)).toEqual(["Working", "Lapsed", "Fresh"]);
    });

    it("is the Filter's Status: a tile ticks its statuses, and only exactly those select it", () => {
      expect(names(querySubmissions(tiled, tile("not_started"), NOW).rows)).toEqual(["Working", "Fresh"]);
      expect(names(querySubmissions(tiled, tile("review_pending"), NOW).rows)).toEqual(["Open transcribed", "Open submitted", "Video"]);
      expect(names(querySubmissions(tiled, tile("reviewed"), NOW).rows)).toEqual(["Advanced", "Rejected video"]);
      expect(names(querySubmissions(tiled, tile("expired"), NOW).rows)).toEqual(["Lapsed"]);
      expect(names(querySubmissions(tiled, { ...tile("reviewed"), decision: ["reject"], q: "video" }, NOW).rows)).toEqual(["Rejected video"]);
      expect(querySubmissions(tiled, tile("all"), NOW).total).toBe(8);
      expect([tileOfStatus([]), tileOfStatus(["in_progress", "not_started"]), tileOfStatus(["expired"]), tileOfStatus(["in_progress"]), tileOfStatus(["expired", "reviewed"])]).toEqual(["all", "not_started", "expired", null, null]);
    });
  });

  it("filters by role and by reviewer (whoever decided or wrote a note)", () => {
    const people = [
      row(1, { name: "Reviewed by Max", reviewers: [{ id: "max", name: "Max Muster" }] }),
      row(2, { name: "Reviewed by both", reviewers: [{ id: "max", name: "Max Muster" }, { id: "jb", name: "Jordan B" }] }),
      row(3, { name: "Nobody yet" }),
      row(4, { name: "Other role", roleId: "designer" }),
      row(5, { name: "Unknown role", roleId: null }),
    ];
    expect(names(querySubmissions(people, query({ reviewer: ["jb"] }), NOW).rows)).toEqual(["Reviewed by both"]);
    expect(names(querySubmissions(people, query({ reviewer: ["max", "jb"] }), NOW).rows)).toEqual(["Reviewed by Max", "Reviewed by both"]);
    expect(names(querySubmissions(people, query({ role: ["designer"] }), NOW).rows)).toEqual(["Other role"]);
    expect(names(querySubmissions(people, query({ role: ["software-engineer"] }), NOW).rows)).toEqual(["Reviewed by Max", "Reviewed by both", "Nobody yet"]);
  });

  it("filters by challenge", () => {
    expect(names(querySubmissions(rows, query({ challenge: ["library-loans"] }), NOW).rows)).not.toContain("Barbara Liskov");
    expect(names(querySubmissions(rows, query({ challenge: ["other"] }), NOW).rows)).toEqual(["Barbara Liskov"]);
  });

  it("filters by date, counted back from now", () => {
    expect(names(querySubmissions(rows, query({ date: "7d" }), NOW).rows)).toEqual(["Ada Lovelace", "Grace Hopper", "Barbara Liskov"]);
    expect(querySubmissions(rows, query({ date: "30d" }), NOW).total).toBe(4);
    expect(querySubmissions(rows, query({ date: "90d" }), NOW).total).toBe(5);
  });

  it("combines search and filters", () => {
    const result = querySubmissions(rows, query({ q: "a", status: ["review_pending"], date: "7d", challenge: ["library-loans"] }), NOW);
    expect(names(result.rows)).toEqual(["Ada Lovelace", "Grace Hopper"]);
  });

  it("sorts by date, newest or oldest first, and by name, status or decision either way (ties newest first)", () => {
    expect(names(querySubmissions(rows, query({ sort: "candidate", dir: "asc" }), NOW).rows)).toEqual(["Ada Lovelace", "Alan Turing", "Barbara Liskov", "Edsger Dijkstra", "Grace Hopper"]);
    expect(names(querySubmissions(rows, query({ sort: "candidate", dir: "desc" }), NOW).rows)[0]).toBe("Grace Hopper");
    expect(names(querySubmissions(rows, query({ sort: "status", dir: "asc" }), NOW).rows)).toEqual(["Alan Turing", "Ada Lovelace", "Grace Hopper", "Barbara Liskov", "Edsger Dijkstra"]);
    const decided = [row(1, { name: "Rejected", decision: "reject" }), row(2, { name: "Advanced", decision: "advance" }), row(3, { name: "Open" })];
    expect(names(querySubmissions(decided, query({ sort: "decision", dir: "asc" }), NOW).rows)).toEqual(["Open", "Advanced", "Rejected"]);
    expect(listSortHref(SUBMISSIONS_LOCATION, DEFAULT_QUERY, "submitted")).toBe(`${SUBMISSIONS_PATH}?dir=asc`);
    expect(listSortHref(SUBMISSIONS_LOCATION, DEFAULT_QUERY, "candidate")).toBe(`${SUBMISSIONS_PATH}?sort=candidate&dir=asc`);
    expect(listSortHref(SUBMISSIONS_LOCATION, query({ sort: "candidate", dir: "asc", page: 3 }), "candidate")).toBe(`${SUBMISSIONS_PATH}?sort=candidate`);
    expect(names(querySubmissions(rows, DEFAULT_QUERY, NOW).rows)).toEqual(["Ada Lovelace", "Grace Hopper", "Barbara Liskov", "Alan Turing", "Edsger Dijkstra"]);
    // Oldest submit first, and the never submitted last either way, newest activity first among them.
    expect(names(querySubmissions(rows, query({ dir: "asc" }), NOW).rows)).toEqual(["Barbara Liskov", "Grace Hopper", "Ada Lovelace", "Alan Turing", "Edsger Dijkstra"]);
  });

  it("leaves the rows it was given as they were", () => {
    const before = names(rows);
    querySubmissions(rows, query({ dir: "asc" }), NOW);
    expect(names(rows)).toEqual(before);
  });
});

describe("Deadline < 24h and Stale > 5d", () => {
  const HOUR_MS = 3_600_000;
  const at = (ms: number) => new Date(NOW.getTime() + ms).toISOString();
  const flagged = [
    row(1, { name: "Due tonight", status: view("invited"), deadline: at(5 * HOUR_MS), invitedAt: daysAgo(6), submittedAt: null, hasSubmission: false }),
    row(2, { name: "Working, due soon", status: view("in_progress"), deadline: at(20 * HOUR_MS), invitedAt: daysAgo(2), submittedAt: null, hasSubmission: false }),
    row(3, { name: "Due in two days", status: view("invited"), deadline: at(48 * HOUR_MS), invitedAt: daysAgo(1), submittedAt: null, hasSubmission: false }),
    row(4, { name: "Submitted, due soon", deadline: at(2 * HOUR_MS) }),
    row(5, { name: "Lapsed", status: view("expired"), deadline: at(-HOUR_MS), invitedAt: daysAgo(9), submittedAt: null, hasSubmission: false }),
  ];

  it("narrows to the not submitted with a deadline within a day, and the invited who never started five days on; an older ?band= link still does", () => {
    expect(names(querySubmissions(flagged, parseSubmissionsQuery({ band: "stale_5d" }), NOW).rows)).toEqual(["Due tonight"]);
    expect(parseSubmissionsQuery({ band: "stale_5d", flag: "deadline_24h" }).flag).toBe("deadline_24h");
    expect(names(querySubmissions(flagged, query({ flag: "deadline_24h" }), NOW).rows)).toEqual(["Due tonight", "Working, due soon"]);
    expect(names(querySubmissions(flagged, query({ flag: "stale_5d" }), NOW).rows)).toEqual(["Due tonight"]);
  });
});

describe("the list a review was opened from", () => {
  it("rides along in the review link, reads back as the same query, and gives the export the same rows", () => {
    const list = query({ status: ["review_pending"], sort: "candidate", dir: "asc", page: 2 });
    const link = reviewLinkOf("/r/abc", list);
    expect(link).toBe("/r/abc?from=status%3Dreview_pending%26sort%3Dcandidate%26dir%3Dasc%26page%3D2");
    expect(listQueryOf(new URL(link, "https://x.test").searchParams.get("from") ?? undefined)).toEqual(list);
    expect(reviewLinkOf("/r/abc", DEFAULT_QUERY)).toBe("/r/abc");
    expect(listQueryOf(undefined)).toEqual(DEFAULT_QUERY);
    const fromBoard = new URL(boardReviewLinkOf("/r/abc", "software-engineer", "/r/roles/software-engineer"), "https://x.test").searchParams;
    expect([listQueryOf(fromBoard.get("from") ?? undefined).role, fromBoard.get("back")]).toEqual([["software-engineer"], "/r/roles/software-engineer"]);
    expect(submissionsExportHref(list)).toBe("/r/submissions/export?status=review_pending&sort=candidate&dir=asc");
    const rows = [row(1, { name: "B" }), row(2, { name: "A" }), row(3, { name: "C", status: view("expired") })];
    expect(names(matchingSubmissions(rows, list, NOW))).toEqual(["A", "B"]);
  });
});

describe("pages of 50", () => {
  const many = Array.from({ length: 2 * PAGE_SIZE + 3 }, (_, index) => row(index));

  it("shows the first 50 and says how many there are", () => {
    const first = querySubmissions(many, DEFAULT_QUERY, NOW);
    expect(first).toMatchObject({ total: 103, page: 1, pageCount: 3, from: 1, to: 50 });
    expect(first.rows).toHaveLength(PAGE_SIZE);
    expect(first.rows[0]?.name).toBe("Candidate 0");
  });

  it("cuts later pages on from where the last one stopped", () => {
    const second = querySubmissions(many, query({ page: 2 }), NOW);
    expect(second).toMatchObject({ page: 2, from: 51, to: 100 });
    expect(second.rows[0]?.name).toBe("Candidate 50");
    expect(querySubmissions(many, query({ page: 3 }), NOW)).toMatchObject({ page: 3, from: 101, to: 103 });
  });

  it("shows the last page for a page past the end, and one empty page when nothing matches", () => {
    expect(querySubmissions(many, query({ page: 9 }), NOW)).toMatchObject({ page: 3, from: 101, to: 103 });
    expect(querySubmissions(many, query({ q: "nobody" }), NOW)).toMatchObject({ rows: [], total: 0, page: 1, pageCount: 1, from: 0, to: 0 });
  });

  it("has one page for 50 rows exactly", () => {
    expect(querySubmissions(many.slice(0, PAGE_SIZE), DEFAULT_QUERY, NOW)).toMatchObject({ pageCount: 1, from: 1, to: 50 });
  });

  it("pages the filtered rows, not all of them", () => {
    const mixed = many.map((each, index) => (index % 2 === 0 ? { ...each, status: view("expired") } : each));
    expect(querySubmissions(mixed, query({ status: ["expired"] }), NOW)).toMatchObject({ total: 52, pageCount: 2 });
  });
});
