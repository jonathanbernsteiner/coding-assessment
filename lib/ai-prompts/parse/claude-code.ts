/**
 * Claude Code writes one JSON lines file per session under ~/.claude/projects/<cwd>/<sessionId>.jsonl.
 * Lines with type "user" or "assistant" carry the conversation; the user's prompt is a string (or
 * text blocks), a tool result comes back as a user line of tool_result blocks, and every assistant
 * content block (text, thinking, tool_use) is its own line sharing message.id. Other line types
 * (hooks, snapshots, request shapes) are not the conversation. ~/.claude/history.jsonl keeps every
 * typed prompt with its sessionId: the fallback for a session whose file is missing. Pure.
 */
import { z } from "zod";
import type { AiMessage, AiSession } from "../schema.ts";
import { cutText, earliestTime, fileStem, isEmptyMessage, isoOrNull, jsonLines, message, promptsBySession, type SessionFile, toolCall } from "./common.ts";

const TOOL = "claude-code";
/** Context Claude Code attaches to a prompt, never typed by the candidate. */
const INJECTED_BLOCK = /^\s*<(system-reminder|local-command|command-name|command-message|bash-input|bash-stdout|bash-stderr)/;

const textBlock = z.object({ type: z.literal("text"), text: z.string() });
const toolUseBlock = z.object({ type: z.literal("tool_use"), name: z.string(), input: z.unknown() });
const otherBlock = z.object({ type: z.string() }).passthrough();
const block = z.union([textBlock, toolUseBlock, otherBlock]);

const conversationLine = z.object({
  type: z.enum(["user", "assistant"]),
  timestamp: z.unknown().optional(),
  sessionId: z.string().optional(),
  /** Sidechains are subagents Claude Code starts; their prompts are Claude's, not the candidate's. */
  isSidechain: z.boolean().optional(),
  message: z.object({
    id: z.string().optional(),
    content: z.union([z.string(), z.array(block)]),
  }),
});
type ConversationLine = z.infer<typeof conversationLine>;

const historyLine = z.object({ display: z.string(), timestamp: z.unknown().optional(), sessionId: z.string().optional() });

const textsOf = (content: readonly unknown[]) => content.map((item) => textBlock.safeParse(item)).flatMap((parsed) => (parsed.success ? [parsed.data.text] : []));
const callsOf = (content: readonly unknown[]) => content.map((item) => toolUseBlock.safeParse(item)).flatMap((parsed) => (parsed.success ? [toolCall(parsed.data.name, parsed.data.input)] : []));
const blocksOf = (content: ConversationLine["message"]["content"]): readonly unknown[] => (typeof content === "string" ? [{ type: "text", text: content }] : content);

function promptText(content: ConversationLine["message"]["content"]): string | null {
  if (typeof content === "string") return content;
  const texts = textsOf(content);
  // A line of tool results only is the tool answering, not the candidate.
  if (texts.length === 0) return null;
  const typed = texts.filter((text) => !INJECTED_BLOCK.test(text));
  return typed.length === 0 ? null : typed.join("\n");
}

function userMessage(line: ConversationLine): AiMessage | null {
  const text = promptText(line.message.content);
  return text === null ? null : message("user", isoOrNull(line.timestamp), text);
}

function assistantMessage(line: ConversationLine): AiMessage {
  const content = blocksOf(line.message.content);
  return message("assistant", isoOrNull(line.timestamp), textsOf(content).join("\n"), callsOf(content));
}

/** Two assistant lines of one API message (same message.id, or no id and both assistant) are one reply, cut like any text (a longer one would fail the record). */
function merged(last: AiMessage, next: AiMessage): AiMessage {
  const text = cutText([last.text, next.text].filter((part) => part !== "").join("\n"));
  return { ...last, at: last.at ?? next.at, text, toolCalls: [...last.toolCalls, ...next.toolCalls] };
}

/** The conversation of a project file's lines, in one pass (linear: each message is appended once). */
function conversationOf(lines: readonly ConversationLine[]): readonly AiMessage[] {
  const messages: AiMessage[] = [];
  let lastId: string | null = null;
  for (const line of lines) {
    if (line.isSidechain === true) continue;
    if (line.type === "user") {
      const prompt = userMessage(line);
      if (prompt !== null) {
        messages.push(prompt);
        lastId = null;
      }
      continue;
    }
    const reply = assistantMessage(line);
    const id = line.message.id ?? null;
    const last = messages.at(-1);
    if (last !== undefined && last.role === "assistant" && id !== null && id === lastId) messages[messages.length - 1] = merged(last, reply);
    else messages.push(reply);
    lastId = id;
  }
  return messages;
}

/** The session in one project file; null when the file holds no conversation. */
export function parseClaudeCodeSession(file: SessionFile): AiSession | null {
  const { records } = jsonLines(file.content);
  const lines = records.map((record) => conversationLine.safeParse(record)).flatMap((parsed) => (parsed.success ? [parsed.data] : []));
  const shown = conversationOf(lines).filter((item) => !isEmptyMessage(item));
  if (shown.length === 0) return null;
  const sessionId = lines.find((line) => line.sessionId !== undefined)?.sessionId ?? fileStem(file.path);
  return { tool: TOOL, sessionId, startedAt: earliestTime(shown), messages: [...shown] };
}

/** The prompts of history.jsonl grouped by session, only for sessions not among `knownSessionIds` (no project file). */
export function parseClaudeCodeHistory(file: SessionFile, knownSessionIds: ReadonlySet<string>): readonly AiSession[] {
  const { records } = jsonLines(file.content);
  const entries = records.map((record) => historyLine.safeParse(record)).flatMap((parsed) => (parsed.success ? [parsed.data] : []));
  const bySession = promptsBySession(entries, (entry) => {
    const id = entry.sessionId ?? fileStem(file.path);
    return knownSessionIds.has(id) || entry.display.trim() === "" ? null : { id, message: message("user", isoOrNull(entry.timestamp), entry.display) };
  });
  return [...bySession].map(([sessionId, messages]) => ({ tool: TOOL, sessionId, startedAt: earliestTime(messages), messages: [...messages] }));
}
