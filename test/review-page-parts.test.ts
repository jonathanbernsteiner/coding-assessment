/** Parts of the review page: the NOTES.md card; the Decision after the status chip only where a decision can be set; previous and next as back and forth arrows; the Video tab with no answer. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DecisionProvider } from "../components/decisions/decision-provider.tsx";
import { ReviewHead } from "../components/review/review-head.tsx";
import { ReviewNav } from "../components/review/review-nav.tsx";
import { OverviewTab } from "../components/review/overview-tab.tsx";
import { VideoTab } from "../components/review/video-tab.tsx";
import { statusViewOfFine } from "../lib/admin/list-status.ts";
import { CHALLENGE_SEEDS } from "../lib/challenges/registry.ts";
import type { ReviewWalk } from "../lib/review/list-context.ts";
import type { TranscriptRecord } from "../lib/transcription/record.ts";
import { pendingAnswer } from "./transcription-helpers.ts";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined, refresh: () => undefined }) }));

const NAME = "Ada Lovelace";
const STATUS = statusViewOfFine("video_missing", "review_pending");
const REVIEW_ID = "a".repeat(24);
const headOf = (canDecide: boolean) =>
  renderToStaticMarkup(
    createElement(DecisionProvider, {
      reviewId: REVIEW_ID,
      decision: "advance",
      children: createElement(ReviewHead, { reviewId: REVIEW_ID, name: NAME, email: "ada@example.com", challengeTitle: "Library Loans", status: STATUS, others: null, canDecide }),
    }),
  );

/** lucide chevron-left and chevron-right. */
const LEFT = 'd="m15 18-6-6 6-6"';
const RIGHT = 'd="m9 18 6-6-6-6"';

describe("the review header", () => {
  it("puts the Decision right after the status chip, showing the review's one decision state", () => {
    const html = headOf(true);
    const statusAt = html.indexOf('class="ui-status');
    const decisionAt = html.indexOf(`aria-label="Decision for ${NAME}"`);
    expect(statusAt).toBeGreaterThan(-1);
    expect(decisionAt).toBeGreaterThan(statusAt);
    expect(html).toContain("decision-select--header");
    expect(html).toMatch(/<span class="ui-select-value">Advance<\/span>/);
  });

  it("shows no Decision on a test run or before submit", () => {
    const html = headOf(false);
    expect(html).not.toContain("Decision for");
    expect(html).not.toContain('role="combobox"');
  });
});

describe("previous and next", () => {
  const entry = (name: string) => ({ reviewId: name, name, status: STATUS, href: `/r/${name}` });
  const walk: ReviewWalk = { entries: [], listTotal: 3, position: 1, total: 3, previous: null, next: entry("Noah") };

  it("are back and forth arrows, previous disabled at the start, with their labels", () => {
    const html = renderToStaticMarkup(createElement(ReviewNav, { walk }));
    expect(html.indexOf(LEFT)).toBeGreaterThan(-1);
    expect(html.indexOf(RIGHT)).toBeGreaterThan(html.indexOf(LEFT));
    expect(html).not.toContain('d="m18 15-6-6-6 6"');
    expect(html).toMatch(/<span class="dx-icon-button review-nav-step" aria-disabled="true" aria-label="Previous candidate"/);
    expect(html).toContain('aria-label="Next candidate: Noah"');
  });
});

describe("the Video walkthrough tab", () => {
  const QUESTIONS = CHALLENGE_SEEDS[0]?.questions ?? [];
  const cut: TranscriptRecord = { token: "t".repeat(64), walkthroughVersion: "0123456789abcdef", runId: "00000000-0000-4000-8000-000000000001", status: "ready", startedAt: "2026-10-26T10:00:00.000Z", finishedAt: "2026-10-26T10:01:00.000Z", error: null, model: "whisper-1", questions: [pendingAnswer(1, null), pendingAnswer(2, null)] };
  const tabOf = (record: TranscriptRecord | null, answered: number) => renderToStaticMarkup(createElement(VideoTab, { reviewId: REVIEW_ID, record, walkthroughDone: true, questions: QUESTIONS, answered }));

  it("says no answers were recorded when none was, cut or not; that it cuts while answers wait", () => {
    expect(tabOf(null, 0)).toContain("No answers were recorded.");
    expect(tabOf(cut, 0)).toContain("No answers were recorded.");
    expect(tabOf(null, 2)).toContain("Cutting the answer clips…");
  });

  it("says no video was stored when answers were given but no clip has video (the Preview's case is the one above)", () => {
    const html = tabOf(cut, 2);
    expect(html).toContain("No video was stored for this walkthrough.");
    expect(html).not.toContain("No answers were recorded.");
  });
});

describe("the Overview tab's NOTES.md card", () => {
  const textOf = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const card = (notesFile: string | null, isSubmitted = true) => textOf(renderToStaticMarkup(createElement(OverviewTab, { notesFile, isSubmitted })));
  it("tells an empty NOTES.md (the starter's, untouched) from a missing one", () => {
    expect(card("")).toBe("NOTES.md The candidate wrote nothing in NOTES.md.");
    expect(card(" \n\n")).toBe("NOTES.md The candidate wrote nothing in NOTES.md.");
    expect(card(null)).toBe("NOTES.md The candidate submitted no NOTES.md.");
  });

  it("renders written notes, and says nothing is read before the submit", () => {
    expect(card("# Plan\n\nSplit the indexes.\n")).toBe("NOTES.md Plan Split the indexes.");
    expect(card("", false)).toBe("NOTES.md NOTES.md is read when the candidate submits.");
  });
});
