/**
 * The review walks the list the reviewer came from (its order,
 * filter and Close), downloads the submitted repo as a zip, and reads the session's commit log.
 */
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { statusViewOfFine } from "../lib/admin/list-status.ts";
import { readZipEntries } from "../lib/challenges/zip.ts";
import { parseCommitLog } from "../lib/review/commit-log.ts";
import { downloadFileName, submissionZip } from "../lib/review/download.ts";
import { listContextOf, reviewWalk, safeBackOf } from "../lib/review/list-context.ts";
import { type ReviewList, reviewPath } from "../lib/review/tabs.ts";
import { boardReviewLinkOf, DEFAULT_QUERY, reviewLinkOf } from "../lib/submissions/params.ts";
import type { SubmissionListRow } from "../lib/submissions/row.ts";
import { submitAssessment } from "../lib/services/submit.ts";
import { ARTIFACT_NAMES, artifactKeyOf } from "../lib/storage/artifact-store.ts";
import { bootAndEnter, createTestContext, type TestContext } from "./helpers.ts";

const NOW = new Date("2026-10-25T18:00:00.000Z");
const at = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000).toISOString();

/** The fields the list's search, filters and sort read. */
function row(reviewId: string, name: string, hoursAgo: number, fine: "transcribed" | "expired" | "invited", decision: "pending" | "advance" = "pending"): SubmissionListRow {
  const list = fine === "transcribed" ? (decision === "pending" ? "review_pending" : "reviewed") : fine === "expired" ? "expired" : "not_started";
  return {
    reviewId,
    name,
    email: `${name.toLowerCase()}@example.com`,
    challengeId: "library-loans",
    roleId: "library-loans",
    status: statusViewOfFine(fine, list),
    invitedAt: at(hoursAgo + 24),
    submittedAt: fine === "transcribed" ? at(hoursAgo) : null,
    hasSubmission: fine === "transcribed",
    activityAt: at(hoursAgo),
    reviewHref: fine === "invited" ? null : `/r/${reviewId}`,
    decision,
    reviewers: [],
  } as unknown as SubmissionListRow;
}

const ROWS = [row("a".repeat(24), "Ada", 1, "transcribed"), row("b".repeat(24), "Ben", 2, "expired"), row("c".repeat(24), "Cy", 3, "transcribed", "advance"), row("d".repeat(24), "Dee", 4, "invited")];
const hrefOf = (reviewId: string, list: ReviewList) => reviewPath(reviewId, "overview", { list });

describe("the list a review came from", () => {
  it("walks the plain list newest submit first, the never submitted after, skipping candidates without a review, with n / N", () => {
    const walk = reviewWalk(ROWS, listContextOf(undefined), "c".repeat(24), NOW, hrefOf);
    expect([walk.position, walk.total, walk.previous?.name, walk.next?.name]).toEqual([2, 3, "Ada", "Ben"]);
    expect(walk.entries.map((entry) => entry.name)).toEqual(["Ada", "Cy", "Ben"]);
  });

  it("counts only the reviews that open, says how many the list holds, and orders ties the same on every load", () => {
    const walk = reviewWalk(ROWS, listContextOf(undefined), "a".repeat(24), NOW, hrefOf, (reviewId) => reviewId !== "b".repeat(24));
    expect([walk.position, walk.total, walk.listTotal, walk.next?.name]).toEqual([1, 2, 4, "Cy"]);
    const twins = [row("f".repeat(24), "Fay", 5, "transcribed"), row("e".repeat(24), "Eve", 5, "transcribed")];
    const order = (rows: readonly SubmissionListRow[]) => reviewWalk(rows, listContextOf(undefined), "e".repeat(24), NOW, hrefOf).entries.map((entry) => entry.name);
    expect(order(twins)).toEqual(order(twins.toReversed()));
  });

  it("keeps the filter and order of the list in the links, and Close goes back to it as it was", () => {
    const query = { ...DEFAULT_QUERY, decision: ["pending" as const, "advance" as const], sort: "submitted" as const, dir: "asc" as const, page: 2 };
    const link = reviewLinkOf(`/r/${"b".repeat(24)}`, query);
    const context = listContextOf(new URL(link, "https://x.test").searchParams.get("from") ?? undefined);
    expect(context.closeHref).toBe("/r/submissions?decision=pending%2Cadvance&dir=asc&page=2");
    // Submitted, oldest first: Cy's submit, then Ada's; Ben never submitted, so he has no decision to match.
    const walk = reviewWalk(ROWS, context, "c".repeat(24), NOW, hrefOf);
    expect([walk.position, walk.total, walk.previous, walk.next?.name]).toEqual([1, 2, null, "Ada"]);
    expect(walk.next?.href).toBe(`/r/${"a".repeat(24)}?from=decision%3Dpending%252Cadvance%26dir%3Dasc%26page%3D2`);
  });

  it("goes back to the role board it came from, keeps `back` on the links, and refuses a `back` that leaves the app", () => {
    const link = boardReviewLinkOf(`/r/${"a".repeat(24)}`, "library-loans", "/r/roles/library-loans");
    const params = new URL(link, "https://x.test").searchParams;
    const context = listContextOf(params.get("from") ?? undefined, params.get("back") ?? undefined);
    expect(context.closeHref).toBe("/r/roles/library-loans");
    expect(hrefOf("a".repeat(24), context)).toContain("back=%2Fr%2Froles%2Flibrary-loans");
    for (const evil of ["https://evil.test/r/x", "//evil.test", "/r/../../x", "/r/x?y=1", "/dashboard", "javascript:alert(1)"]) expect(safeBackOf(evil)).toBeNull();
    expect(listContextOf(undefined, "//evil.test").closeHref).toBe("/r/submissions");
  });

  it("from a role board, walks the board's order: column by column, newest first in each", () => {
    const rows = [...ROWS, row("e".repeat(24), "Eve", 5, "transcribed")];
    const params = new URL(boardReviewLinkOf(`/r/${"a".repeat(24)}`, "library-loans", "/r/roles/library-loans"), "https://x.test").searchParams;
    const board = listContextOf(params.get("from") ?? undefined, params.get("back") ?? undefined);
    const names = (context: ReturnType<typeof listContextOf>) => reviewWalk(rows, context, "a".repeat(24), NOW, hrefOf).entries.map((entry) => entry.name);
    // Review pending (Ada, Eve), Reviewed (Cy), Expired (Ben); Dee never started, so she has no review to open.
    expect([board.order, names(board)]).toEqual(["board", ["Ada", "Eve", "Cy", "Ben"]]);
    expect(names(listContextOf(undefined))).toEqual(["Ada", "Cy", "Eve", "Ben"]);
    expect(listContextOf(params.get("from") ?? undefined, "/r/roles/library-loans/settings").order).toBe("list");
  });

  it("keeps the open candidate in the list a decision took them out of, at their place, with `from`; reads anything odd as the plain list", () => {
    // Ada was set to Advance from the Review pending tile: she stays first of the two, the next link keeps the tile.
    const walk = reviewWalk(ROWS, listContextOf("status=review_pending"), "c".repeat(24), NOW, hrefOf);
    expect([walk.position, walk.total, walk.previous?.name, walk.next]).toEqual([2, 2, "Ada", null]);
    expect(walk.previous?.href).toBe(`/r/${"a".repeat(24)}?from=status%3Dreview_pending`);
    // Moved on to Ada, Cy is no longer kept: the tile holds Ada alone.
    expect(reviewWalk(ROWS, listContextOf("status=review_pending"), "a".repeat(24), NOW, hrefOf).total).toBe(1);
    expect(listContextOf("evil=<script>&sort=sideways")).toEqual({ from: "", back: null, query: DEFAULT_QUERY, order: "list", closeHref: "/r/submissions" });
    expect(listContextOf(42).closeHref).toBe("/r/submissions");
  });
});

describe("Download submission", () => {
  it("turns the stored gzip tar into a zip of every file, git history included, under a plain file name", async () => {
    const folder = await mkdtemp(join(tmpdir(), "v-download-"));
    await mkdir(join(folder, "library-loans", ".git"), { recursive: true });
    await writeFile(join(folder, "library-loans", "main.py"), "print('hi')\n");
    await writeFile(join(folder, "library-loans", ".git", "HEAD"), "ref: refs/heads/main\n");
    execFileSync("tar", ["-czf", join(folder, "repo.tar.gz"), "-C", folder, "library-loans"], { env: { ...process.env, COPYFILE_DISABLE: "1" } });
    const zip = submissionZip(await readFile(join(folder, "repo.tar.gz")));
    const entries = readZipEntries(zip).filter((entry) => !entry.isDirectory);
    expect(entries.map((entry) => entry.name).toSorted()).toEqual(["library-loans/.git/HEAD", "library-loans/main.py"]);
    expect(entries.find((entry) => entry.name === "library-loans/main.py")?.read().toString("utf8")).toBe("print('hi')\n");
    expect([downloadFileName("Ada Lovelace"), downloadFileName("Zoë O'Brien"), downloadFileName("李")]).toEqual(["ada-lovelace-submission.zip", "zoe-o-brien-submission.zip", "candidate-submission.zip"]);
  });
});

describe("the session's commit log", () => {
  const log = [
    "\u001e9c1d2e4\u001f2026-10-25T10:40:00-07:00\u001fGuard the weekly run\n\n3\t1\tapp/report.py\n2\t0\ttests/test_report.py",
    "\u001e7b3a9f0\u001f2026-10-25T10:20:00-07:00\u001fAdd the logo\n\n-\t-\tlogo.png",
    "\u001e436c545\u001f2026-10-25T10:00:00-07:00\u001fstarter\n\n10\t0\tREADME.md",
  ].join("\n");

  it("reads each commit after the start with its own date, changed lines and files, newest first", () => {
    expect(parseCommitLog(log)).toEqual([
      { hash: "9c1d2e4", at: "2026-10-25T17:40:00.000Z", subject: "Guard the weekly run", added: 5, removed: 1, files: 2 },
      { hash: "7b3a9f0", at: "2026-10-25T17:20:00.000Z", subject: "Add the logo", added: 0, removed: 0, files: 1 },
    ]);
  });

  it("has none for a submission without a stored log, and none for a repo with only the starter", () => {
    expect(parseCommitLog(null)).toBeNull();
    expect(parseCommitLog(log.split("\n\u001e").at(-1) ?? "")).toEqual([]);
    expect(parseCommitLog("")).toEqual([]);
  });
});

describe("the commit log at submit", () => {
  let ctx: TestContext;
  afterEach(() => ctx.cleanup());

  it("is stored under its own key when the workspace hands one over, and left out when it does not", async () => {
    ctx = await createTestContext();
    const withLog = { ...ctx.deps, workspaces: { ...ctx.deps.workspaces, collect: async () => ({ notes: null, gitLog: "abc1234 notes\n", tarball: Buffer.from("t"), aiSessions: null, commitLog: "\u001eabc1234\u001f2026-10-25T10:00:00Z\u001fnotes\n\n1\t0\tNOTES.md" }) } };
    const first = await ctx.newInvite();
    await bootAndEnter(withLog, first.token);
    await submitAssessment(withLog, first.token, "candidate");
    const stored = await ctx.deps.artifacts.get(artifactKeyOf(first.token, ARTIFACT_NAMES.commitLog));
    expect(parseCommitLog(stored?.toString("utf8") ?? null)).toEqual([{ hash: "abc1234", at: "2026-10-25T10:00:00.000Z", subject: "notes", added: 1, removed: 0, files: 1 }]);

    const second = await ctx.deps.invites.create({ ...first, token: "e".repeat(64), email: "grace@example.com" }).then(() => "e".repeat(64));
    await bootAndEnter(ctx.deps, second);
    await submitAssessment(ctx.deps, second, "candidate");
    expect(await ctx.deps.artifacts.get(artifactKeyOf(second, ARTIFACT_NAMES.commitLog))).toBeNull();
  });
});

describe("the test run banner", () => {
  it("says it is a test run outside the pipeline and links back to Test runs", async () => {
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { TestRunBanner } = await import("../components/review/test-run-banner.tsx");
    const html = renderToStaticMarkup(createElement(TestRunBanner, { name: "Sam Reviewer #1", backHref: "/r/assessments/library-loans?tab=try-it-out" }));
    expect(html.replace(/<[^>]+>/g, "")).toBe("Test run · Sam Reviewer #1. Made by the team, so it is left out of all counts.Back to the test runs");
    expect(html).toContain('href="/r/assessments/library-loans?tab=try-it-out"');
  });
});
