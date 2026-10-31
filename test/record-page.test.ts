/** The record page as it first renders, the code area around the browser IDE, and the breather countdown. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Breather } from "../components/walkthrough/breather.tsx";
import { CodeAreaView } from "../components/walkthrough/code-area.tsx";
import { MicPanel } from "../components/walkthrough/device-panels.tsx";
import { RecordRoom } from "../components/walkthrough/record-room.tsx";
import { defaultFile, walkthroughFirstFiles } from "../lib/submission/tree.ts";
import { formatSeconds } from "../lib/walkthrough/timing.ts";
import { QUESTION_TEXTS, README as README_PATH } from "./challenge.ts";
import { TIMING } from "./walkthrough-helpers.ts";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {}, replace: () => {} }) }));

const textOf = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const README = { path: "README.md", bytes: 9, content: "# Task\n" };
const NOTES = { path: "NOTES.md", bytes: 8, content: "# Notes\n" };
const IDE_URL = "https://sb-ide.example.test/?tkn=secret";
const TOKEN = "d".repeat(64);

const recordRoom = (status: "not_started" | "recording", nextIndex: number = 0, exploreLeftMs: number = TIMING.exploreMs) =>
  renderToStaticMarkup(
    createElement(RecordRoom, {
      finishedView: null,
      token: TOKEN,
      title: "Library Loans",
      files: [NOTES, README],
      initialProgress: { status, take: status === "recording" ? 1 : null, nextIndex },
      exploreLeftMs,
      isExploreStarted: exploreLeftMs < TIMING.exploreMs,
      timing: TIMING,
      questions: QUESTION_TEXTS,
      readme: README_PATH,
    }),
  );
const codeArea = (props: Omit<Parameters<typeof CodeAreaView>[0], "readme">) => renderToStaticMarkup(createElement(CodeAreaView, { ...props, readme: README_PATH }));

describe("the record page as it opens", () => {
  it("always asks for a new share of the entire screen, with the explore clock already running", () => {
    const html = recordRoom("not_started");
    expect(html).toContain('role="dialog"');
    expect(textOf(html)).toContain("Share the whole screen Share the whole screen, not a window or tab, so reviewers see everything you do. The preparation countdown has started: 0:02 remaining. Share whole screen");
    expect(textOf(html)).not.toMatch(/Chrome Tab|Screen 1|asks next/);
    expect(textOf(html)).toContain("Get ready");
  });

  it("asks again after a reload mid walkthrough, for the question it continues with", () => {
    expect(textOf(recordRoom("recording", 3))).toContain("Your recording was interrupted. Share the whole screen again to continue with question 4 of 4.");
  });

  it("starts with the read-only code while the browser IDE starts, README.md first", () => {
    const text = textOf(recordRoom("not_started"));
    expect(text).toContain("Starting your browser IDE with a terminal…");
    expect(text).toContain("README.md Rendered Source Task");
    expect(defaultFile(["NOTES.md", "README.md"], walkthroughFirstFiles(README_PATH))).toBe("README.md");
    expect(defaultFile(["NOTES.md", "app/x.py"], walkthroughFirstFiles(README_PATH))).toBe("NOTES.md");
    expect(defaultFile(["NOTES.md", "docs/TASK.md"], walkthroughFirstFiles("docs/TASK.md"))).toBe("docs/TASK.md");
  });
});

describe("the record page's layout", () => {
  it("fills the window: a top bar with the title, the code, a divider to drag, the questions column and the camera thumbnail", () => {
    const html = recordRoom("not_started");
    expect(html).toContain('<div class="record-room" style="--camera-dock:148px"><header class="record-bar"><span class="record-bar-brand">Coding Assessment</span><h1 class="record-bar-title" title="Library Loans">Library Loans</h1><div class="record-bar-end"><div class="mic-panel">');
    expect(html).toContain('<div class="record-body"><div class="code-area">');
    expect(html).toContain('<div class="record-divider" role="separator" aria-orientation="vertical" aria-label="Resize the questions panel" aria-controls="record-questions" aria-valuemin="280"');
    expect(html).toContain('tabindex="0"></div><aside id="record-questions" class="record-panel" aria-live="polite">');
    // The thumbnail starts docked at the bottom right of the questions column, over its buttons.
    expect(html).toContain('<div class="camera-thumb" data-docked="" style="width:176px;height:132px;right:16px;bottom:64px" role="group" aria-label="Your camera preview"');
    expect(html).toContain('<span class="camera-thumb-resize" aria-hidden="true"></span>');
  });

  it("has no Mic panel: a compact picker with a thin meter in the top bar, no hint while there is sound", () => {
    const text = textOf(recordRoom("not_started"));
    expect(text).not.toMatch(/\bMic\b|No sound\?/);
    const html = recordRoom("not_started");
    expect(html).toContain('<div class="level-meter" role="meter" aria-label="Microphone level"');
  });

  it("says No sound? only while the microphone is silent, and a failed switch in its place", () => {
    const mic = (isSilent: boolean, problem: string | null = null) =>
      renderToStaticMarkup(createElement(MicPanel, { microphones: [{ deviceId: "a", label: "Built-in Microphone" }], micId: "a", onPick: () => {}, level: 0, isSilent, problem }));
    expect(textOf(mic(false))).not.toContain("No sound?");
    expect(mic(true)).toMatch(/^<div class="mic-panel"><p class="no-sound" role="status" title="No sound\? Pick another microphone and check it isn&#x27;t muted\.">No sound\? Pick another microphone and check it isn&#x27;t muted\.<\/p>/);
    const failed = mic(true, "We couldn't switch to that microphone, so the current one stays on.");
    expect(failed).toMatch(/^<div class="mic-panel"><p class="mic-problem" role="alert"/);
    expect(textOf(failed)).not.toContain("No sound?");
    // The picker is never greyed: it switches while a question records.
    expect(failed).not.toMatch(/<button[^>]*class="dropdown-trigger"[^>]*disabled/);
  });
});

describe("the code area around the browser IDE", () => {
  it("shows the IDE once it runs, without sending the record page's link as referrer", () => {
    const html = codeArea({ ide: { status: "ready", url: IDE_URL }, files: [NOTES, README] });
    expect(html).toContain(`<iframe src="${IDE_URL.replace("&", "&amp;")}" title="Browser IDE"`);
    expect(html).toContain('referrerPolicy="no-referrer"');
    expect(textOf(html)).toBe("Your submission");
  });

  it("says only YOUR CODE over the IDE", () => {
    expect(textOf(codeArea({ ide: { status: "ready", url: IDE_URL }, files: [README] }))).toBe("Your submission");
  });

  it("keeps the read-only view with a plain line when the IDE cannot start, and without one when there is no repo", () => {
    const failed = textOf(codeArea({ ide: { status: "read_only", reason: "failed" }, files: [NOTES, README] }));
    expect(failed).toMatch(/^The browser IDE with a terminal couldn't start\. Your code is shown read only instead\. Your submission/);
    const unavailable = textOf(codeArea({ ide: { status: "read_only", reason: "unavailable" }, files: null }));
    expect(unavailable).toBe("Your submitted files can't be shown right now. Your walkthrough still records as usual.");
  });
});

describe("the breather", () => {
  it("counts down with the seconds left, and is no button", () => {
    const html = renderToStaticMarkup(createElement(Breather, { totalMs: 46_000, nextHref: "/c/x/record" }));
    expect(html).toMatch(/^<div class="breather" role="timer"/);
    expect(html).not.toContain("<button");
    expect(html).toContain('<span class="breather-fill" style="transform:scaleX(1)"></span>');
    expect(textOf(html)).toBe("The next page opens in 46s");
    expect(formatSeconds(45_001)).toBe("46s");
    expect(formatSeconds(0)).toBe("0s");
  });
});
