/**
 * What the review page's AI chats tab and its summary tile show around the conversation, computed
 * from an AiPromptsRecord: the tool tabs with the candidate's prompt counts, the session tabs, the
 * tab's links, the tile. The conversation itself is prompts-turns.ts. Watching only: nothing here grades. Pure.
 */
import { AI_TOOL_LABELS, AI_TOOLS, type AiPromptsRecord, type AiSession, type AiTool } from "../ai-prompts/schema.ts";
import { formatDateTime } from "../format/dates.ts";
import { candidatePromptCount, candidatePromptsPerTool } from "./prompts-count.ts";
import { reviewPath } from "./tabs.ts";

export const AI_PROMPTS_STAT_LABEL = "AI prompts";

/** The summary card's AI prompts number (lib/review/stat-tiles.ts): the count and the tools under it. */
export interface PromptsStat {
  readonly value: string;
  readonly sub: string | null;
}
const SEPARATOR = " · ";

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

const sessionLabel = (index: number) => `Session ${index + 1}`;

/** The tool of `?tool=`, null for none or one we do not record. */
export function aiToolOf(raw: unknown): AiTool | null {
  return AI_TOOLS.find((tool) => tool === raw) ?? null;
}

/** One tab per tool the candidate prompted, in AI_TOOLS order, counting the candidate's own prompts only. */
export function toolTabsOf(record: Pick<AiPromptsRecord, "sessions">): readonly ToolTab[] {
  return candidatePromptsPerTool(record).map(({ tool, prompts }) => ({ tool, label: AI_TOOL_LABELS[tool], prompts }));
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

/** The tab at a tool, a session and, after "Load more", the number of prompts shown. */
export function promptsPath(reviewId: string, tool: AiTool, session: SessionPick = "all", shown: number | null = null): string {
  const base = `${reviewPath(reviewId, "prompts")}&tool=${tool}`;
  const withSession = session === "all" ? base : `${base}&session=${session + 1}`;
  return shown === null ? withSession : `${withSession}&shown=${shown}`;
}

/** "All", "Session 1", "Session 2": only when the tool has more than one session (one would say nothing). */
export function sessionTabsOf(reviewId: string, tool: AiTool, sessions: number): readonly SessionTab[] {
  if (sessions < 2) return [];
  const each = Array.from({ length: sessions }, (_, index) => ({ id: String(index), label: sessionLabel(index), href: promptsPath(reviewId, tool, index) }));
  return [{ id: "all", label: "All", href: promptsPath(reviewId, tool) }, ...each];
}

/** "Session 2 · Oct 24, 2026, 1:28 PM PT": the line between two sessions under "All". */
export function sessionBreakText(index: number, startedAt: string | null): string {
  return startedAt === null ? sessionLabel(index) : `${sessionLabel(index)}${SEPARATOR}${formatDateTime(startedAt)}`;
}

/**
 * The summary number: the candidate's prompts over every tool with the tools under it; null when nothing
 * was collected, so the number is left out.
 */
export function aiPromptsStat(record: Pick<AiPromptsRecord, "sessions"> | null): PromptsStat | null {
  if (record === null) return null;
  const tools = candidatePromptsPerTool(record).map(({ tool }) => AI_TOOL_LABELS[tool]);
  return { value: String(candidatePromptCount(record)), sub: tools.length === 0 ? null : tools.join(", ") };
}
