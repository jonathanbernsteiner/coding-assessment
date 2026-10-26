/** What the AI chats tab counts and pages: the candidate's own prompts, Also detected, Load more, the source line and the timeline events. */
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PromptsTab } from "../components/review/ai-prompts/prompts-tab.tsx";
import { PROMPTS_TEXT } from "../components/review/ai-prompts/texts.ts";
import type { AiMessage, AiPromptsRecord, AiSession } from "../lib/ai-prompts/schema.ts";
import { alsoDetectedOf, candidatePromptCount, isCandidatePrompt, promptTimelineEvents } from "../lib/review/prompts-count.ts";
import { conversationPage, PROMPTS_PAGE, shownOf, turnsOf } from "../lib/review/prompts-turns.ts";
import { aiPromptsStat, toolTabsOf } from "../lib/review/prompts-view.ts";

const textOf = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const TOKEN = "c".repeat(64);
const REVIEW_ID = "1".repeat(24);
const MINUTE_MS = 60_000;
const START_MS = Date.parse("2026-10-24T20:00:00.000Z");
const at = (minute: number) => new Date(START_MS + minute * MINUTE_MS).toISOString();

const user = (text: string, minute: number): AiMessage => ({ role: "user", at: at(minute), text, toolCalls: [] });
const reply = (text: string, minute: number): AiMessage => ({ role: "assistant", at: at(minute), text, toolCalls: [] });
const INTERRUPTED = "[Request interrupted by user for tool use]";
const COMPACTED = "This session is being continued from a previous conversation that ran out of context. The conversation is summarized below:";

function session(tool: AiSession["tool"], id: string, messages: readonly AiMessage[]): AiSession {
  return { tool, sessionId: id, startedAt: messages[0]?.at ?? null, messages: [...messages] };
}

function record(sessions: readonly AiSession[]): AiPromptsRecord {
  return { version: 1, token: TOKEN, collectedAt: at(90), sessions: [...sessions], unreadable: [] };
}

/** `count` prompts, each answered, one minute apart. */
const manyPrompts = (count: number, from = 0) => Array.from({ length: count }, (_, index) => [user(`Prompt ${from + index + 1}`, from + index), reply(`Answer ${from + index + 1}`, from + index)]).flat();

const WITH_REQUESTS = record([
  session("claude-code", "c1", [user("Find the bug", 1), reply("Looking.", 2), user(INTERRUPTED, 3), user(COMPACTED, 4), user("Now fix it", 5), reply("Fixed.", 6)]),
  session("aider", "a1", [user("Add a test", 10), reply("Added.", 11)]),
]);

describe("the count rule", () => {
  it("counts the candidate's own prompts only; requests the tool wrote itself stay in the conversation", () => {
    expect(isCandidatePrompt({ role: "user", text: "Find the bug" })).toBe(true);
    expect(isCandidatePrompt({ role: "user", text: INTERRUPTED })).toBe(false);
    expect(isCandidatePrompt({ role: "user", text: COMPACTED })).toBe(false);
    expect(isCandidatePrompt({ role: "assistant", text: "Find the bug" })).toBe(false);
    expect(candidatePromptCount(WITH_REQUESTS)).toBe(3);
    expect(candidatePromptCount(WITH_REQUESTS, "claude-code")).toBe(2);
    expect(toolTabsOf(WITH_REQUESTS)).toEqual([
      { tool: "claude-code", label: "Claude Code", prompts: 2 },
      { tool: "aider", label: "Aider", prompts: 1 },
    ]);
    expect(aiPromptsStat(WITH_REQUESTS)).toEqual({ value: "3", sub: "Claude Code, Aider" });
    expect(turnsOf(WITH_REQUESTS.sessions[0] ?? session("codex", "x", [])).map((turn) => turn.role)).toEqual(["user", "assistant", "request", "request", "user", "assistant"]);
  });

  it("shows such a request muted, labelled as written by the tool", () => {
    const html = renderToStaticMarkup(h(PromptsTab, { reviewId: REVIEW_ID, record: WITH_REQUESTS, isSubmitted: true, toolParam: null, sessionParam: undefined, shownParam: undefined }));
    expect(html.match(/data-role="request"/g)).toHaveLength(2);
    expect(textOf(html)).toContain(`${PROMPTS_TEXT.request} ${INTERRUPTED}`);
  });
});

describe("Also detected", () => {
  it("lists the workspace's other coding tools with the plain reason", () => {
    expect(alsoDetectedOf(WITH_REQUESTS)).toEqual(["codex", "copilot"]);
    expect(alsoDetectedOf(record([]))).toEqual(["claude-code", "codex", "copilot", "aider"]);
    const html = renderToStaticMarkup(h(PromptsTab, { reviewId: REVIEW_ID, record: WITH_REQUESTS, isSubmitted: true, toolParam: null, sessionParam: undefined, shownParam: undefined }));
    expect(textOf(html)).toContain("Also detected Codex Copilot installed, no prompts captured");
  });

  it("is left out when every tool was prompted", () => {
    const all = record([session("claude-code", "c", [user("a", 1)]), session("codex", "x", [user("b", 2)]), session("copilot", "p", [user("c", 3)]), session("aider", "d", [user("d", 4)])]);
    expect(alsoDetectedOf(all)).toEqual([]);
    expect(renderToStaticMarkup(h(PromptsTab, { reviewId: REVIEW_ID, record: all, isSubmitted: true, toolParam: null, sessionParam: undefined, shownParam: undefined }))).not.toContain(PROMPTS_TEXT.alsoDetected);
  });
});

describe("the source line", () => {
  it("says where the log comes from and that the candidate could have edited it, once on the tab", () => {
    const html = renderToStaticMarkup(h(PromptsTab, { reviewId: REVIEW_ID, record: WITH_REQUESTS, isSubmitted: true, toolParam: null, sessionParam: undefined, shownParam: undefined }));
    expect(html.match(/class="prompts-source"/g)).toHaveLength(1);
    expect(textOf(html)).toContain("From the coding tools' logs in the workspace, read at submit. The candidate could have edited them.");
  });
});

describe("paging", () => {
  const long = record([session("claude-code", "c1", manyPrompts(30)), session("claude-code", "c2", manyPrompts(15, 30))]);

  it("shows the first 40 prompts over the sessions in order, with each prompt's reply, then counts the rest", () => {
    const page = conversationPage(long.sessions.map((item, index) => ({ session: item, index })), PROMPTS_PAGE);
    expect(page.sessions.map((item) => item.turns.filter((turn) => turn.role === "user").length)).toEqual([30, 10]);
    expect(page.sessions[1]?.turns.at(-1)).toMatchObject({ role: "assistant", parts: [{ kind: "text", text: "Answer 40" }] });
    expect(page.remaining).toBe(5);
    const all = conversationPage(long.sessions.map((item, index) => ({ session: item, index })), 80);
    expect(all.remaining).toBe(0);
    expect(all.sessions.map((item) => item.turns.length)).toEqual([60, 30]);
  });

  it("reads ?shown= as a number of prompts, never fewer than one page", () => {
    expect(shownOf(undefined)).toBe(40);
    expect(shownOf("80")).toBe(80);
    expect(shownOf("7")).toBe(40);
    expect(shownOf("x")).toBe(40);
  });

  it("ends the tab with Load more (N remaining), linking the next page without jumping to the top", () => {
    const first = renderToStaticMarkup(h(PromptsTab, { reviewId: REVIEW_ID, record: long, isSubmitted: true, toolParam: null, sessionParam: undefined, shownParam: undefined }));
    expect(first.match(/data-role="user"/g)).toHaveLength(40);
    expect(textOf(first)).toContain("Load more (5 remaining)");
    expect(first).toContain(`href="/r/${REVIEW_ID}?tab=prompts&amp;tool=claude-code&amp;shown=80"`);
    const second = renderToStaticMarkup(h(PromptsTab, { reviewId: REVIEW_ID, record: long, isSubmitted: true, toolParam: null, sessionParam: undefined, shownParam: "80" }));
    expect(second.match(/data-role="user"/g)).toHaveLength(45);
    expect(second).not.toContain("Load more");
  });
});

describe("the prompts as timeline events", () => {
  it("numbers the candidate's prompts over every tool in time order, with the tool, the first words and the length", () => {
    const longPrompt = "Please explain in detail why the search index rounds half up and the other one down";
    const events = promptTimelineEvents(record([
      session("aider", "a1", [user("Add a test", 10)]),
      session("claude-code", "c1", [user(longPrompt, 1), user(INTERRUPTED, 2), { role: "user", at: null, text: "no time", toolCalls: [] }]),
    ]));
    expect(events).toEqual([
      { number: 1, at: at(1), tool: "claude-code", toolLabel: "Claude Code", firstWords: "Please explain in detail why the search index…", chars: longPrompt.length },
      { number: 2, at: at(10), tool: "aider", toolLabel: "Aider", firstWords: "Add a test", chars: 10 },
      { number: 3, at: null, tool: "claude-code", toolLabel: "Claude Code", firstWords: "no time", chars: 7 },
    ]);
  });
});
