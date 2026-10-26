import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseAiderChatHistory, parseAiderInputHistory } from "../lib/ai-prompts/parse/aider.ts";
import { parseClaudeCodeHistory, parseClaudeCodeSession } from "../lib/ai-prompts/parse/claude-code.ts";
import { parseCodexHistory, parseCodexSession } from "../lib/ai-prompts/parse/codex.ts";
import { cutText, isoOrNull, jsonLines, MAX_TOOL_INPUT_CHARS, type SessionFile, toolCallInput, TRUNCATION_MARKER } from "../lib/ai-prompts/parse/common.ts";
import { parseCopilotSession } from "../lib/ai-prompts/parse/copilot.ts";
import { parseSessionFiles } from "../lib/ai-prompts/parse/index.ts";
import { countPrompts, MAX_MESSAGE_CHARS } from "../lib/ai-prompts/schema.ts";
import { candidatePromptsPerTool } from "../lib/review/prompts-count.ts";

const FIXTURES = join(import.meta.dirname, "fixtures", "ai-sessions");
const fixture = (name: string, path: string): SessionFile => ({ path, content: readFileSync(join(FIXTURES, name), "utf8") });

const CLAUDE_SESSION = "6a7187cd-5d9e-4335-9073-38887de6394c";
const claudeFile = () => fixture("claude-code.jsonl", `.claude/projects/-vercel-sandbox-library-loans/${CLAUDE_SESSION}.jsonl`);
const claudeHistory = () => fixture("claude-history.jsonl", ".claude/history.jsonl");
const codexFile = () => fixture("codex-rollout.jsonl", ".codex/sessions/2026/10/24/rollout-2026-10-24T20-30-00-019a1b2c.jsonl");
const codexHistory = () => fixture("codex-history.jsonl", ".codex/history.jsonl");
const copilotFile = () => fixture("copilot-events.jsonl", ".copilot/session-state/7c1e2d3f-0000-4000-8000-000000000003/events.jsonl");
const aiderChat = () => fixture("aider.chat.history.md", ".aider.chat.history.md");
const aiderInput = () => fixture("aider.input.history", ".aider.input.history");

describe("shared helpers", () => {
  it("cuts long texts with the marker and leaves short ones alone", () => {
    const long = "x".repeat(MAX_MESSAGE_CHARS + 5);
    expect(cutText(long)).toHaveLength(MAX_MESSAGE_CHARS);
    expect(cutText(long).endsWith(TRUNCATION_MARKER)).toBe(true);
    expect(cutText("short")).toBe("short");
  });

  it("reads JSON lines and counts the cut off ones", () => {
    expect(jsonLines('{"a":1}\n\n{"b":2}\n{"c":')).toEqual({ records: [{ a: 1 }, { b: 2 }], badLines: 1 });
  });

  it("takes ISO strings and epochs in seconds or milliseconds as times, nothing else", () => {
    expect(isoOrNull("2026-10-24T20:25:14.064Z")).toBe("2026-10-24T20:25:14.064Z");
    expect(isoOrNull(1792873514064)).toBe("2026-10-24T20:25:14.064Z");
    expect(isoOrNull(1792873514)).toBe("2026-10-24T20:25:14.000Z");
    expect(isoOrNull("yesterday")).toBeNull();
    expect(isoOrNull(undefined)).toBeNull();
  });

  it("summarises a tool call's input as the command, the path, or its JSON", () => {
    expect(toolCallInput({ command: "ls app", description: "List" })).toBe("ls app");
    expect(toolCallInput({ command: ["bash", "-lc", "ls tests"], workdir: "/x" })).toBe("ls tests");
    expect(toolCallInput({ file_path: "/a/b.py" })).toBe("file_path: /a/b.py");
    expect(toolCallInput({ other: 1 })).toBe('{"other":1}');
    expect(toolCallInput("x".repeat(MAX_TOOL_INPUT_CHARS * 2))).toHaveLength(MAX_TOOL_INPUT_CHARS);
  });
});

describe("Claude Code", () => {
  it("reads the prompts and replies of a project file, merging one API message's lines and keeping its tool calls", () => {
    const session = parseClaudeCodeSession(claudeFile());
    expect(session).not.toBeNull();
    expect(session?.sessionId).toBe(CLAUDE_SESSION);
    expect(session?.startedAt).toBe("2026-10-24T20:25:14.064Z");
    expect(session?.messages.map((item) => [item.role, item.text.split("\n")[0], item.at])).toEqual([
      ["user", "Which module should I read first?", "2026-10-24T20:25:14.064Z"],
      ["assistant", "I'll look at the two indexes first.", "2026-10-24T20:25:20.000Z"],
      ["assistant", "Two indexes compute the same search rank. Line two.", "2026-10-24T20:26:00.000Z"],
      ["user", "And what would you fix first?", "2026-10-24T20:27:00.000Z"],
      ["assistant", "Delete index_v2 and keep one index.", "2026-10-24T20:27:05.000Z"],
      ["user", "thanks", "2026-10-24T20:27:30.000Z"],
      ["assistant", "You're welcome.", "2026-10-24T20:27:31.000Z"],
    ]);
    expect(session?.messages[1]?.toolCalls).toEqual([
      { name: "Bash", input: "ls app" },
      { name: "Read", input: "file_path: /vercel/sandbox/library-loans/app/index.py" },
    ]);
  });

  it("leaves out sidechains, tool results and injected reminders, and survives a cut off last line", () => {
    const session = parseClaudeCodeSession(claudeFile());
    const texts = session?.messages.map((item) => item.text).join("\n") ?? "";
    expect(texts).not.toContain("Subagent");
    expect(texts).not.toContain("Found two copies");
    expect(texts).not.toContain("system-reminder");
    expect(texts).not.toContain("index_v2.py\n");
    expect(texts).not.toContain("cut off");
    expect(countPrompts({ sessions: session === null ? [] : [session] })).toBe(3);
  });

  it("returns nothing for a file without conversation", () => {
    expect(parseClaudeCodeSession({ path: ".claude/projects/x/y.jsonl", content: '{"type":"mode","mode":"normal"}\n' })).toBeNull();
  });

  it("falls back to history.jsonl only for sessions without a project file", () => {
    const sessions = parseClaudeCodeHistory(claudeHistory(), new Set([CLAUDE_SESSION]));
    expect(sessions).toHaveLength(1);
    expect(sessions[0]?.sessionId).toBe("deadbeef-0000-4000-8000-000000000001");
    expect(sessions[0]?.messages.map((item) => item.text)).toEqual(["Summarise the test suite", "How many snapshot tests are there?"]);
    expect(sessions[0]?.messages[0]?.at).toBe("2026-10-24T20:26:40.000Z");
  });
});

describe("Codex", () => {
  it("reads typed prompts and shown replies, with shell and patch calls, and skips the injected context", () => {
    const session = parseCodexSession(codexFile());
    expect(session?.sessionId).toBe("019a1b2c-3d4e-7f80-9a1b-2c3d4e5f6a7b");
    expect(session?.startedAt).toBe("2026-10-24T20:30:00.000Z");
    expect(session?.messages.map((item) => [item.role, item.text])).toEqual([
      ["user", "Which tests would you trust?"],
      ["assistant", ""],
      ["assistant", "None of the snapshot tests, they are regenerated on failure."],
      ["user", "ok, write that into NOTES.md"],
      ["assistant", "Done."],
    ]);
    expect(session?.messages[1]?.toolCalls).toEqual([
      { name: "shell", input: "ls tests" },
      { name: "apply_patch", input: "*** Begin Patch\n*** Update File: NOTES.md\n+trust nothing\n*** End Patch" },
    ]);
    const texts = session?.messages.map((item) => item.text).join("\n") ?? "";
    expect(texts).not.toContain("environment_context");
    expect(texts).not.toContain("Be brief");
  });

  it("falls back to history.jsonl for sessions without a rollout", () => {
    const sessions = parseCodexHistory(codexHistory(), new Set(["019a1b2c-3d4e-7f80-9a1b-2c3d4e5f6a7b"]));
    expect(sessions.map((session) => [session.sessionId, session.messages[0]?.text, session.messages[0]?.at])).toEqual([
      ["019a9999-0000-4000-8000-000000000002", "Explain the weekly report", "2026-10-24T20:33:20.000Z"],
    ]);
  });
});

describe("Copilot", () => {
  it("reads user and assistant messages with the tool requests, once each", () => {
    const session = parseCopilotSession(copilotFile());
    expect(session?.sessionId).toBe("7c1e2d3f-0000-4000-8000-000000000003");
    expect(session?.messages.map((item) => [item.role, item.text, item.toolCalls.length])).toEqual([
      ["user", "Where is the duplicated HTTP client?", 0],
      ["assistant", "", 1],
      ["assistant", "In app/helpers/web.py and app/core/fetcher.py.", 0],
    ]);
    expect(session?.messages[1]?.toolCalls[0]).toEqual({ name: "grep", input: "path: app · pattern: httpx" });
  });
});

describe("Aider", () => {
  it("reads every run of the chat history: prompts as headings, replies as text, edits and commits as tool calls", () => {
    const sessions = parseAiderChatHistory(aiderChat());
    expect(sessions.map((session) => [session.sessionId, session.startedAt, session.messages.length])).toEqual([
      ["aider-1", "2026-10-24T20:50:01.000Z", 5],
      ["aider-2", "2026-10-24T21:05:00.000Z", 2],
    ]);
    const [first] = sessions;
    expect(first?.messages.map((item) => [item.role, item.text.split("\n")[0]])).toEqual([
      ["user", "Add a NOTES.md with the open points"],
      ["assistant", "I'll add the notes file."],
      ["user", "/add app/main.py"],
      ["user", "What does main.py do?"],
      ["assistant", "It wires the web app."],
    ]);
    expect(first?.messages[0]?.text).toBe("Add a NOTES.md with the open points\nand keep it short");
    expect(first?.messages[1]?.toolCalls).toEqual([
      { name: "edit", input: "NOTES.md" },
      { name: "commit", input: "a1b2c3d Add NOTES.md with the plan" },
    ]);
    expect(first?.messages[1]?.text).not.toContain("Tokens:");
  });

  it("reads the input history as prompts with their times", () => {
    const session = parseAiderInputHistory(aiderInput());
    expect(session?.messages.map((item) => [item.text, item.at])).toEqual([
      ["Add a NOTES.md with the open points\nand keep it short", "2026-10-24T20:50:30.000Z"],
      ["What does main.py do?", "2026-10-24T20:52:00.000Z"],
    ]);
  });
});

describe("all files of an archive", () => {
  it("routes every file to its tool, oldest session first, and counts prompts per tool", () => {
    const parsed = parseSessionFiles([aiderInput(), copilotFile(), codexHistory(), codexFile(), claudeHistory(), claudeFile(), aiderChat(), { path: ".bash_history", content: "ls\n" }]);
    expect(parsed.unreadable).toEqual([]);
    expect(parsed.sessions.map((session) => `${session.tool}:${session.sessionId}`)).toEqual([
      `claude-code:${CLAUDE_SESSION}`,
      "claude-code:deadbeef-0000-4000-8000-000000000001",
      "codex:019a1b2c-3d4e-7f80-9a1b-2c3d4e5f6a7b",
      "codex:019a9999-0000-4000-8000-000000000002",
      "copilot:7c1e2d3f-0000-4000-8000-000000000003",
      "aider:aider-1",
      "aider:aider-2",
    ]);
    const counted = { sessions: [...parsed.sessions] };
    expect(candidatePromptsPerTool(counted)).toEqual([
      { tool: "claude-code", prompts: 5 },
      { tool: "codex", prompts: 3 },
      { tool: "copilot", prompts: 1 },
      { tool: "aider", prompts: 4 },
    ]);
    expect(countPrompts(counted)).toBe(13);
  });

  it("uses the Aider input history only when the chat history is missing", () => {
    expect(parseSessionFiles([aiderInput()]).sessions.map((session) => session.sessionId)).toEqual(["aider-input-history"]);
    expect(parseSessionFiles([aiderInput(), aiderChat()]).sessions.map((session) => session.sessionId)).toEqual(["aider-1", "aider-2"]);
  });

  it("lists a file its parser cannot read and keeps the rest", () => {
    const broken: SessionFile = { path: ".claude/projects/x/broken.jsonl", content: { toString: () => "not a string" } as unknown as string };
    const parsed = parseSessionFiles([broken, codexFile()]);
    expect(parsed.sessions).toHaveLength(1);
    expect(parsed.unreadable).toHaveLength(1);
    expect(parsed.unreadable[0]).toMatch(/^\.claude\/projects\/x\/broken\.jsonl: /);
  });
});
