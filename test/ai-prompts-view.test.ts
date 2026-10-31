/** The AI chats tab and its pure helpers, rendered to HTML, plus the summary tile, the review tabs and the disclosure row. */
import { createElement as h, createRef } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RecordingDialog } from "../components/recording-dialog.tsx";
import { PromptTurn } from "../components/review/ai-prompts/prompt-turn.tsx";
import { PromptsTab } from "../components/review/ai-prompts/prompts-tab.tsx";
import { PROMPTS_TEXT } from "../components/review/ai-prompts/texts.ts";
import { ReviewTabs } from "../components/review/review-tabs.tsx";
import type { AiMessage, AiPromptsRecord } from "../lib/ai-prompts/schema.ts";
import { countPrompts } from "../lib/ai-prompts/schema.ts";
import { isLongText, MAX_VISIBLE_LINES, toolsSummary, type Turn, turnText, turnTime, turnsOf } from "../lib/review/prompts-turns.ts";
import { activeToolOf, aiPromptsStat, aiToolOf, promptsPath, sessionBreakText, sessionPickOf, sessionTabsOf, toolTabsOf } from "../lib/review/prompts-view.ts";
import { PLAIN_LIST, REVIEW_TABS, reviewPath } from "../lib/review/tabs.ts";

const textOf = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const TOKEN = "b".repeat(64);
const REVIEW_ID = "0".repeat(24);

const user = (text: string, at: string | null = "2026-10-24T20:25:00.000Z"): AiMessage => ({ role: "user", at, text, toolCalls: [] });
const reply = (text: string, toolCalls: AiMessage["toolCalls"] = [], at: string | null = "2026-10-24T20:26:00.000Z"): AiMessage => ({ role: "assistant", at, text, toolCalls });
const LONG_REPLY = Array.from({ length: MAX_VISIBLE_LINES + 2 }, (_, index) => `Line ${index + 1}`).join("\n");
const THREE_CALLS = [{ name: "Bash", input: "ls app" }, { name: "Read", input: "file_path: app/index.py" }, { name: "Grep", input: "pattern: lookup" }];

function record(): AiPromptsRecord {
  return {
    version: 1,
    token: TOKEN,
    collectedAt: "2026-10-24T20:30:00.000Z",
    sessions: [
      {
        tool: "claude-code",
        sessionId: "c1",
        startedAt: "2026-10-24T20:25:00.000Z",
        // Claude Code logs one assistant message per API call: the tab shows them as one reply.
        messages: [user("Explain the indexes"), reply("Looking at the repo.", THREE_CALLS.slice(0, 1)), reply(LONG_REPLY, THREE_CALLS.slice(1)), user("thanks"), reply("Welcome.")],
      },
      { tool: "claude-code", sessionId: "c2", startedAt: "2026-10-24T20:28:00.000Z", messages: [user("second session"), reply("ok")] },
      { tool: "codex", sessionId: "x1", startedAt: "2026-10-24T20:29:00.000Z", messages: [user("Which tests?"), reply("None.")] },
    ],
    unreadable: [],
  };
}

const tab = (overrides: Partial<Parameters<typeof PromptsTab>[0]> = {}) =>
  renderToStaticMarkup(h(PromptsTab, { reviewId: REVIEW_ID, record: record(), isSubmitted: true, toolParam: null, sessionParam: undefined, shownParam: undefined, ...overrides }));

describe("the helpers", () => {
  it("make one tab per tool used, with the prompt count, in the tools' order", () => {
    expect(toolTabsOf(record())).toEqual([
      { tool: "claude-code", label: "Claude Code", prompts: 3 },
      { tool: "codex", label: "Codex", prompts: 1 },
    ]);
    expect(countPrompts(record())).toBe(4);
  });

  it("open the requested tool when it was used, else the first one, and nothing when none was", () => {
    const tabs = toolTabsOf(record());
    expect(activeToolOf(tabs, "codex")).toBe("codex");
    expect(activeToolOf(tabs, "aider")).toBe("claude-code");
    expect(activeToolOf(tabs, null)).toBe("claude-code");
    expect(activeToolOf([], null)).toBeNull();
    expect(aiToolOf("codex")).toBe("codex");
    expect(aiToolOf("gemini")).toBeNull();
  });

  it("pick a session by its 1-based number, and all of them for anything else", () => {
    expect(sessionPickOf("2", 2)).toBe(1);
    expect(sessionPickOf("1", 2)).toBe(0);
    expect(sessionPickOf("3", 2)).toBe("all");
    expect(sessionPickOf("0", 2)).toBe("all");
    expect(sessionPickOf("x", 2)).toBe("all");
    expect(sessionPickOf(undefined, 2)).toBe("all");
    expect(promptsPath(REVIEW_ID, "codex")).toBe(`/r/${REVIEW_ID}?tab=prompts&tool=codex`);
    expect(promptsPath(REVIEW_ID, "codex", 1)).toBe(`/r/${REVIEW_ID}?tab=prompts&tool=codex&session=2`);
  });

  it("offer session tabs only when a tool ran more than once", () => {
    expect(sessionTabsOf(REVIEW_ID, "codex", 1)).toEqual([]);
    expect(sessionTabsOf(REVIEW_ID, "claude-code", 2).map((item) => item.label)).toEqual(["All", "Session 1", "Session 2"]);
    expect(sessionTabsOf(REVIEW_ID, "claude-code", 2)[2]?.href).toBe(`/r/${REVIEW_ID}?tab=prompts&tool=claude-code&session=2`);
  });

  it("merge the tool's answers between two prompts into one turn, prose and tool calls in the order they came", () => {
    const turns = turnsOf(record().sessions[0] ?? { messages: [] });
    expect(turns.map((turn) => turn.role)).toEqual(["user", "assistant", "user", "assistant"]);
    expect(turns[1]?.parts).toEqual([
      { kind: "text", text: "Looking at the repo." },
      { kind: "tools", calls: THREE_CALLS.slice(0, 1) },
      { kind: "text", text: LONG_REPLY },
      { kind: "tools", calls: THREE_CALLS.slice(1) },
    ]);
    expect(turnText(turns[1] ?? { parts: [] })).toBe(`Looking at the repo.\n\n${LONG_REPLY}`);
    expect(turns[1]?.at).toBe("2026-10-24T20:26:00.000Z");
  });

  it("fold tool calls in a row into one block, and prose in a row into paragraphs", () => {
    const turns = turnsOf({ messages: [user("go"), reply("", THREE_CALLS.slice(0, 1)), reply("", THREE_CALLS.slice(1)), reply("Done."), reply("Really.")] });
    expect(turns[1]?.parts).toEqual([{ kind: "tools", calls: THREE_CALLS }, { kind: "text", text: "Done.\n\nReally." }]);
    expect(turns.map((turn: Turn) => turn.role)).toEqual(["user", "assistant"]);
    expect(toolsSummary(THREE_CALLS)).toBe("3 tool calls");
    expect(toolsSummary(THREE_CALLS.slice(0, 1))).toBe("Bash");
  });

  it("write the time in Pacific time, and nothing when the tool logged none", () => {
    expect(turnTime({ at: "2026-10-24T20:25:00.000Z" })).toBe("1:25 PM");
    expect(turnTime({ at: null })).toBeNull();
    expect(sessionBreakText(1, "2026-10-24T20:28:00.000Z")).toBe("Session 2 · Oct 24, 2026, 1:28 PM PT");
    expect(sessionBreakText(0, null)).toBe("Session 1");
  });

  it("call a text long when it runs past six lines by breaks or by length", () => {
    expect(isLongText(LONG_REPLY)).toBe(true);
    expect(isLongText("x".repeat(2_000))).toBe(true);
    expect(isLongText("one line")).toBe(false);
  });

  it("give the summary number the count with the tools, 0 for a submit without AI, nothing when nothing was collected", () => {
    expect(aiPromptsStat(record())).toEqual({ value: "4", sub: "Claude Code, Codex" });
    expect(aiPromptsStat({ sessions: [] })).toEqual({ value: "0", sub: null });
    expect(aiPromptsStat(null)).toBeNull();
  });
});

describe("the review tabs", () => {
  it("run from Summary to Feedback, each with an icon", () => {
    expect(REVIEW_TABS).toEqual(["overview", "code", "video", "prompts", "timeline", "feedback"]);
    const html = renderToStaticMarkup(h(ReviewTabs, { reviewId: REVIEW_ID, active: "prompts", list: PLAIN_LIST }));
    expect(textOf(html)).toBe("Summary Code Recording AI chats Activity Feedback");
    expect(html).toContain(`href="/r/${REVIEW_ID}?tab=prompts"`);
    expect(reviewPath(REVIEW_ID, "prompts")).toBe(`/r/${REVIEW_ID}?tab=prompts`);
    expect(html.match(/<svg/g)).toHaveLength(REVIEW_TABS.length);
  });
});

describe("the AI chats tab", () => {
  it("shows a tab per tool with its count, session tabs, and the active tool's conversation as turns", () => {
    const html = tab();
    expect(html).toContain('aria-label="AI tools"');
    // the tools and the sessions are segmented controls under the page's tabs.
    expect(html).toMatch(/<a class="segment prompts-segment" aria-current="page" href="\/r\/0{24}\?tab=prompts&amp;tool=claude-code">Claude Code<span class="ui-count prompts-segment-count">3<\/span><\/a>/);
    expect(html).toContain('Codex<span class="ui-count prompts-segment-count">1</span>');
    expect(html).toContain('class="segments prompts-segments prompts-segments--tools"');
    expect(html).toContain('class="segments prompts-segments prompts-segments--sessions"');
    expect(html).not.toContain('class="ui-tabs"');
    expect(textOf(html)).toContain("All Session 1 Session 2");
    expect(html.match(/<article class="prompt-turn prompt-turn--(user|assistant)"/g)).toHaveLength(6);
    expect(html).toContain('<time class="prompt-time" dateTime="2026-10-24T20:25:00.000Z">1:25 PM</time>');
    expect(html).toContain('<time class="prompt-time" dateTime="2026-10-24T20:26:00.000Z">1:26 PM</time>');
    expect(textOf(html)).toContain("Session 2 · Oct 24, 2026, 1:28 PM PT");
    expect(textOf(html)).not.toContain("Which tests?");
  });

  it("opens the requested tool and the requested session", () => {
    expect(textOf(tab({ toolParam: "codex" }))).toContain("Which tests?");
    expect(textOf(tab({ toolParam: "codex" }))).not.toContain("Explain the indexes");
    expect(textOf(tab({ toolParam: "codex" }))).not.toContain("Session 1");
    const second = tab({ sessionParam: "2" });
    expect(textOf(second)).toContain("second session");
    expect(textOf(second)).not.toContain("Explain the indexes");
    expect(second).toMatch(/<a class="segment prompts-segment" aria-current="page" href="[^"]*session=2">Session 2/);
  });

  it("cuts a long reply with Show more, renders its Markdown without raw HTML, and folds tool calls under one line", () => {
    const turn: Turn = { role: "assistant", at: null, parts: [{ kind: "text", text: `**Bold** <script>alert(1)</script>\n${LONG_REPLY}` }, { kind: "tools", calls: THREE_CALLS }] };
    const html = renderToStaticMarkup(h(PromptTurn, { turn }));
    expect(html).toContain('class="prompt-reply prompt-cut"');
    expect(html).toContain(">Show more</button>");
    expect(html).toContain("<strong>Bold</strong>");
    expect(html).not.toContain("<script>");
    expect(textOf(html)).toContain("3 tool calls");
    expect(html).toContain('<span class="prompt-tool-name">Bash</span> <code>ls app</code>');
    expect(html.indexOf("Line 8")).toBeLessThan(html.indexOf("3 tool calls"));
    const short = renderToStaticMarkup(h(PromptTurn, { turn: { ...turn, parts: [{ kind: "text", text: "ok" }, { kind: "tools", calls: [{ name: "Bash", input: "ls" }] }] } }));
    expect(short).not.toContain("Show more");
    expect(textOf(short)).toContain("ok Bash Input Bash ls");
  });

  it("keeps the candidate's prompt as plain text in a bubble at the right", () => {
    const html = renderToStaticMarkup(h(PromptTurn, { turn: { role: "user", at: null, parts: [{ kind: "text", text: "**not bold** <b>x</b>" }] } }));
    expect(html).toContain('class="prompt-turn prompt-turn--user"');
    expect(html).toContain('<div class="prompt-bubble"><p class="prompt-plain">**not bold** &lt;b&gt;x&lt;/b&gt;</p></div>');
    expect(html).not.toContain("<time");
  });

  it("says why it is empty: not submitted yet, nothing collected, or no tool used", () => {
    expect(textOf(tab({ record: null, isSubmitted: false }))).toBe(PROMPTS_TEXT.notYet);
    expect(textOf(tab({ record: null }))).toBe(`${PROMPTS_TEXT.notCollected} ${PROMPTS_TEXT.notCollectedHint}`);
    expect(textOf(tab({ record: { ...record(), sessions: [] } }))).toBe(`${PROMPTS_TEXT.empty} ${PROMPTS_TEXT.emptyHint}`);
  });

  it("names the files it could not read", () => {
    expect(textOf(tab({ record: { ...record(), unreadable: [".codex/history.jsonl: broken"] } }))).toContain("Not read: .codex/history.jsonl: broken");
  });
});

describe("the disclosure", () => {
  it("has an AI use row saying the prompts and replies inside the workspace are recorded", () => {
    const text = textOf(renderToStaticMarkup(h(RecordingDialog, { ref: createRef<HTMLDialogElement>(), retentionMonths: 6 })));
    expect(text).toContain("AI use Your conversations with the AI coding tools inside the workspace (Claude Code, Codex, Copilot, Aider): your prompts and their replies");
    expect(text).toContain("AI tools you use outside the workspace are not recorded.");
    expect(text).not.toContain("we only see what ends up in the repo");
    expect(text).toContain("6 months");
  });
});
