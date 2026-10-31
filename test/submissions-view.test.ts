/** What the Submissions pages and the review summary show: the pager, the stats and the summary card, in plain words. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SummaryCard } from "../components/review/summary-card.tsx";
import { Pagination } from "../components/submissions/pagination.tsx";
import { ReviewersCell } from "../components/submissions/reviewers-cell.tsx";
import type { SessionFacts } from "../lib/review/session-facts.ts";
import { formatSessionMinutes, type StatTile, statTiles, type TileInputs } from "../lib/review/stat-tiles.ts";
import { SUBMISSIONS_LOCATION } from "../lib/submissions/location.ts";
import { DEFAULT_QUERY } from "../lib/submissions/params.ts";
import type { SubmissionsPage } from "../lib/submissions/query.ts";

const MINUTE_MS = 60_000;
const LIMIT_MS = 30 * MINUTE_MS;
const textOf = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();

const FINISHED: SessionFacts = {
  startedAt: "2026-10-23T16:05:00.000Z",
  submittedAt: "2026-10-23T16:33:40.000Z",
  timeUsedMs: 28 * MINUTE_MS + 40_000,
  timeLimitMs: LIMIT_MS,
  submittedByTimeUp: false,
};

const NOW = new Date("2026-10-23T18:00:00.000Z");
const BOOTED = "2026-10-23T16:04:00.000Z";
const tilesOf = (facts: SessionFacts, overrides: Partial<TileInputs> = {}) => statTiles({ commits: 4, filesTouched: 12, facts, bootedAt: BOOTED, answers: { answered: 7, total: 7 }, now: NOW, ...overrides });
const rows = (tiles: readonly StatTile[]) => tiles.map((tile) => [tile.label, tile.value, tile.sub]);

describe("review summary numbers", () => {
  it("reads commits, files touched, the session in minutes of the limit, walkthrough answers and the submit day and time", () => {
    expect(rows(tilesOf(FINISHED))).toEqual([
      ["Commits", "4", "this session"],
      ["Files touched", "12", "against the starter"],
      ["Session", "29m", "of 30 min"],
      ["Walkthrough", "7/7", "questions answered"],
      ["Submitted", "Oct 23, 2026", "9:33 AM"],
    ]);
    expect(tilesOf({ ...FINISHED, submittedByTimeUp: true }).at(-1)?.sub).toBe("9:33 AM, time ran out");
    expect([formatSessionMinutes(40_000), formatSessionMinutes(71 * MINUTE_MS + 10_000)]).toEqual(["<1m", "71m"]);
  });

  it("measures a candidate who submitted without opening the workspace from Assessment started, and shows their true 0 commits and files", () => {
    const neverOpened = { ...FINISHED, startedAt: null, timeUsedMs: null, submittedAt: "2026-10-23T16:04:40.000Z" };
    expect(rows(tilesOf(neverOpened, { commits: 0, filesTouched: 0 })).slice(0, 3)).toEqual([
      ["Commits", "0", "this session"],
      ["Files touched", "0", "against the starter"],
      ["Session", "<1m", "workspace never opened"],
    ]);
  });

  it("leaves out a number with no data instead of a dash: a missing log or repo, no walkthrough yet, no submit yet", () => {
    expect(tilesOf(FINISHED, { commits: null, filesTouched: null, answers: null }).map((tile) => tile.id)).toEqual(["session", "submitted"]);
    const working = { startedAt: FINISHED.startedAt, submittedAt: null, timeUsedMs: 12 * MINUTE_MS, timeLimitMs: LIMIT_MS, submittedByTimeUp: false };
    expect(rows(tilesOf(working, { commits: null, filesTouched: null, answers: null }))).toEqual([["Session", "12m", "of 30 min, running"]]);
    // The whole limit used before the automatic submit lands: the clock no longer runs.
    expect(rows(tilesOf({ ...working, timeUsedMs: LIMIT_MS }, { commits: null, filesTouched: null, answers: null }))).toEqual([["Session", "30m", "of 30 min, time up"]]);
    expect(tilesOf({ ...working, startedAt: null, timeUsedMs: null }, { commits: null, filesTouched: null, answers: null })).toEqual([]);
    expect(tilesOf({ ...FINISHED, startedAt: null, timeUsedMs: null }, { bootedAt: null }).map((tile) => tile.id)).toEqual(["commits", "files", "answers", "submitted"]);
  });

  it("puts the AI prompts number first when prompts were collected, with the tools under it", () => {
    expect(rows(tilesOf(FINISHED, { aiPrompts: { value: "19", sub: "Claude Code, Codex" } })).slice(0, 2)).toEqual([
      ["AI prompts", "19", "Claude Code, Codex"],
      ["Commits", "4", "this session"],
    ]);
    expect(tilesOf(FINISHED, { aiPrompts: null })[0]?.id).toBe("commits");
  });

  it("renders the Coding Assessment summary card: the strip, then label, mono value and sub line per number, nothing for developers", () => {
    const html = renderToStaticMarkup(createElement(SummaryCard, { tiles: tilesOf(FINISHED) }));
    expect(textOf(html)).toBe("Submission Commits 4 this session Files touched 12 against the starter Session 29m of 30 min Walkthrough 7/7 questions answered Submitted Oct 23, 2026 9:33 AM");
    expect(html).toContain('class="review-stat-value">29m<');
    expect(textOf(html)).not.toMatch(/pnpm|token|null|undefined|—/i);
  });
});

function page(overrides: Partial<SubmissionsPage>): SubmissionsPage {
  return { rows: [], total: 120, page: 1, pageCount: 3, from: 1, to: 50, counts: { all: 120, not_started: 0, review_pending: 0, reviewed: 0, expired: 0 }, ...overrides };
}

describe("pager", () => {
  it("says which rows show and links the next page, keeping the search and filters", () => {
    const html = renderToStaticMarkup(createElement(Pagination, { location: SUBMISSIONS_LOCATION, query: { ...DEFAULT_QUERY, q: "ada", status: ["expired"] }, result: page({}) }));
    expect(textOf(html)).toBe("Showing 1–50 of 120 Previous Next");
    expect(html).toContain('href="/r/submissions?q=ada&amp;status=expired&amp;page=2"');
    expect(html).toMatch(/<span[^>]*aria-disabled="true"[^>]*>Previous<\/span>/);
  });

  it("links back from the last page, and shows the range alone for a single page", () => {
    const last = renderToStaticMarkup(createElement(Pagination, { location: SUBMISSIONS_LOCATION, query: { ...DEFAULT_QUERY, page: 3 }, result: page({ page: 3, from: 101, to: 120 }) }));
    expect(textOf(last)).toBe("Showing 101–120 of 120 Previous Next");
    expect(last).toContain('href="/r/submissions?page=2"');
    expect(last).toMatch(/<span[^>]*aria-disabled="true"[^>]*>Next<\/span>/);
    expect(textOf(renderToStaticMarkup(createElement(Pagination, { location: SUBMISSIONS_LOCATION, query: DEFAULT_QUERY, result: page({ total: 12, pageCount: 1, to: 12 }) })))).toBe("Showing 1–12 of 12");
  });
});

describe("reviewers cell", () => {
  const cell = (names: readonly string[]) => {
    const reviewers = names.map((name) => ({ id: name.toLowerCase(), name }));
    return renderToStaticMarkup(createElement("table", null, createElement("tbody", null, createElement("tr", null, createElement(ReviewersCell, { reviewers })))));
  };

  it("shows up to three round avatars with the name on hover, folds the rest and names everyone for screen readers", () => {
    const html = cell(["Ada Lovelace", "Max Weber", "Grace Hopper", "Alan Turing", "Linus"]);
    expect(textOf(html)).toBe("AL MW GH +2");
    expect(html).toContain('aria-label="Reviewed by Ada Lovelace, Max Weber, Grace Hopper, Alan Turing, Linus"');
    expect(html).toContain('data-tip="Ada Lovelace"');
    expect(html).toContain('data-tip="Alan Turing, Linus"');
  });

  it("shows a dash before anyone decided or wrote a note", () => {
    expect(textOf(cell([]))).toBe("—");
  });
});
