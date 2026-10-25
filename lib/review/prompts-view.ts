/**
 * What the review page's AI Prompts tab and its summary tile show, computed from an AiPromptsRecord:
 * the tool tabs with their prompt counts, the session tabs, the conversation as turns. Watching only:
 * nothing here grades. Pure.
 */
import { AI_TOOL_LABELS, AI_TOOLS, type AiMessage, type AiPromptsRecord, type AiSession, type AiTool, type AiToolCall, countPrompts, promptsPerTool } from "../ai-prompts/schema.ts";
import { formatClock, formatShortDateTime } from "../submissions/format.ts";
import { NOT_YET, type SessionStat } from "./session-stats.ts";
import { reviewPath } from "./tabs.ts";

export const AI_PROMPTS_STAT_LABEL = "AI prompts";
/** A text longer than this many lines is cut on the page until "Show more". */
export const MAX_VISIBLE_LINES = 6;
/** Characters that fill about one line of a reply: a text this long times MAX_VISIBLE_LINES is cut too. */
const CHARS_PER_LINE = 90;
const SEPARATOR = " · ";
/** The reply parts one turn joins: separate API messages read as paragraphs. */
const PART_SEPARATOR = "\n\n";

export type SessionPick = "all" | number;

export interface ToolTab {
  readonly tool: AiTool;
  readonly label: string;
  /** The candidate's prompts to this tool, shown as the tab's count pill. */
  readonly prompts: number;
}

export interface SessionTab {
  readonly id: string;
  readonly label: string;
  readonly href: string;
}

/** A piece of a turn in the order the tool logged it: prose, or the tool calls between two pieces of prose. */
export type TurnPart = { readonly kind: "text"; readonly text: string } | { readonly kind: "tools"; readonly calls: readonly AiToolCall[] };

/** One step of a conversation: the candidate's prompt, or everything the tool answered until the next prompt. */
export interface Turn {
  readonly role: "user" | "assistant";
  readonly at: string | null;
  readonly parts: readonly TurnPart[];
}

export const toolCallsText = (calls: number) => `${calls} ${calls === 1 ? "tool call" : "tool calls"}`;
export const sessionLabel = (index: number) => `Session ${index + 1}`;

/** The tool of `?tool=`, null for none or one we do not record. */
export function aiToolOf(raw: unknown): AiTool | null {
  return AI_TOOLS.find((tool) => tool === raw) ?? null;
}

/** One tab per tool that was used, in AI_TOOLS order. */
export function toolTabsOf(record: Pick<AiPromptsRecord, "sessions">): readonly ToolTab[] {
  return promptsPerTool(record).map(({ tool, prompts }) => ({ tool, label: AI_TOOL_LABELS[tool], prompts }));
}

/** The tool whose conversation opens: the one asked for when it was used, else the first used; null when none was. */
export function activeToolOf(tabs: readonly ToolTab[], requested: AiTool | null): AiTool | null {
  return tabs.find((tab) => tab.tool === requested)?.tool ?? tabs[0]?.tool ?? null;
}

/** The tool's sessions with something to show, in the record's order (oldest first). */
export function sessionsOf(record: Pick<AiPromptsRecord, "sessions">, tool: AiTool): readonly AiSession[] {
  return record.sessions.filter((session) => session.tool === tool && session.messages.length > 0);
}

/** `?session=2` is the second session (0-based 1); anything else, or a number past the end, is all of them. */
export function sessionPickOf(raw: unknown, sessions: number): SessionPick {
  const number = typeof raw === "string" && /^\d+$/.test(raw) ? Number(raw) : Number.NaN;
  return number >= 1 && number <= sessions ? number - 1 : "all";
}

export function promptsPath(reviewId: string, tool: AiTool, session: SessionPick = "all"): string {
  const base = `${reviewPath(reviewId, "prompts")}&tool=${tool}`;
  return session === "all" ? base : `${base}&session=${session + 1}`;
}

/** "All", "Session 1", "Session 2": only when the tool has more than one session (one would say nothing). */
export function sessionTabsOf(reviewId: string, tool: AiTool, sessions: number): readonly SessionTab[] {
  if (sessions < 2) return [];
  const each = Array.from({ length: sessions }, (_, index) => ({ id: String(index), label: sessionLabel(index), href: promptsPath(reviewId, tool, index) }));
  return [{ id: "all", label: "All", href: promptsPath(reviewId, tool) }, ...each];
}

function partsOf(message: AiMessage): readonly TurnPart[] {
  const text: readonly TurnPart[] = message.text.trim() === "" ? [] : [{ kind: "text", text: message.text }];
  const tools: readonly TurnPart[] = message.toolCalls.length === 0 ? [] : [{ kind: "tools", calls: message.toolCalls }];
  return [...text, ...tools];
}

function appendPart(parts: readonly TurnPart[], next: TurnPart): readonly TurnPart[] {
  const last = parts.at(-1);
  if (last?.kind === "text" && next.kind === "text") return [...parts.slice(0, -1), { kind: "text", text: `${last.text}${PART_SEPARATOR}${next.text}` }];
  if (last?.kind === "tools" && next.kind === "tools") return [...parts.slice(0, -1), { kind: "tools", calls: [...last.calls, ...next.calls] }];
  return [...parts, next];
}

/** The tool's answers between two prompts read as one reply, its prose and its tool calls in the order they came. */
export function turnsOf(session: Pick<AiSession, "messages">): readonly Turn[] {
  return session.messages.reduce<readonly Turn[]>((turns, message) => {
    const last = turns.at(-1);
    if (message.role === "assistant" && last?.role === "assistant") {
      return [...turns.slice(0, -1), { ...last, at: last.at ?? message.at, parts: partsOf(message).reduce(appendPart, last.parts) }];
    }
    return [...turns, { role: message.role, at: message.at, parts: partsOf(message) }];
  }, []);
}

/** The turn's prose, for the Show more decision. */
export const turnText = (turn: Pick<Turn, "parts">) => turn.parts.flatMap((part) => (part.kind === "text" ? [part.text] : [])).join(PART_SEPARATOR);

/** "9:33 AM PDT" when the tool logged a time. */
export const turnTime = (turn: Pick<Turn, "at">): string | null => (turn.at === null ? null : formatClock(turn.at));

/** The folded line of a tool block: the call's name when it is one, else "3 tool calls". */
export function toolsSummary(calls: readonly AiToolCall[]): string {
  return calls.length === 1 ? (calls[0]?.name ?? toolCallsText(1)) : toolCallsText(calls.length);
}

/** "Session 2 · Oct 24, 1:28 PM PDT": the line between two sessions under "All". */
export function sessionBreakText(index: number, startedAt: string | null): string {
  return startedAt === null ? sessionLabel(index) : `${sessionLabel(index)}${SEPARATOR}${formatShortDateTime(startedAt)}`;
}

/** True when the text would run past MAX_VISIBLE_LINES: by its line breaks or by its length. */
export function isLongText(text: string): boolean {
  return text.split("\n").length > MAX_VISIBLE_LINES || text.length > MAX_VISIBLE_LINES * CHARS_PER_LINE;
}

/** The summary tile: the prompts over every tool with the tools under it; a dash when nothing was collected. */
export function aiPromptsStat(record: Pick<AiPromptsRecord, "sessions"> | null): SessionStat {
  if (record === null) return { label: AI_PROMPTS_STAT_LABEL, value: NOT_YET, detail: null };
  const tools = promptsPerTool(record).map(({ tool }) => AI_TOOL_LABELS[tool]);
  return { label: AI_PROMPTS_STAT_LABEL, value: String(countPrompts(record)), detail: tools.length === 0 ? null : tools.join(", ") };
}
