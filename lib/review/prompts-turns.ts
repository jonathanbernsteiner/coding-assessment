/**
 * The AI chats tab's conversation: messages folded into turns (the candidate's prompt, a request
 * the tool wrote itself, or the tool's whole reply until the next prompt, its prose and tool calls in
 * the order they came), and the page of turns shown (the first PROMPTS_PAGE prompts, then Load more). Pure.
 */
import type { AiMessage, AiSession, AiToolCall } from "../ai-prompts/schema.ts";
import { formatTime } from "../format/dates.ts";
import { isCandidatePrompt } from "./prompts-count.ts";

/** Prompts shown at first, and added by every "Load more". */
export const PROMPTS_PAGE = 40;
/** A text longer than this many lines is cut on the page until "Show more". */
export const MAX_VISIBLE_LINES = 6;
/** Characters that fill about one line of a reply: a text this long times MAX_VISIBLE_LINES is cut too. */
const CHARS_PER_LINE = 90;
/** The reply parts one turn joins: separate API messages read as paragraphs. */
const PART_SEPARATOR = "\n\n";

/** A piece of a turn in the order the tool logged it: prose, or the tool calls between two pieces of prose. */
export type TurnPart = { readonly kind: "text"; readonly text: string } | { readonly kind: "tools"; readonly calls: readonly AiToolCall[] };

/** user: the candidate's own prompt. request: a "user" message the tool wrote itself (not counted). assistant: the reply. */
export interface Turn {
  readonly role: "user" | "request" | "assistant";
  readonly at: string | null;
  readonly parts: readonly TurnPart[];
}

export interface ShownSession {
  /** The session's place among the tool's sessions (0-based). */
  readonly index: number;
  readonly session: AiSession;
  readonly turns: readonly Turn[];
}

export interface ConversationPage {
  readonly sessions: readonly ShownSession[];
  /** The candidate's prompts not shown yet. */
  readonly remaining: number;
}

const toolCallsText = (calls: number) => `${calls} ${calls === 1 ? "tool call" : "tool calls"}`;

function partsOf(message: AiMessage): readonly TurnPart[] {
  const text: readonly TurnPart[] = message.text.trim() === "" ? [] : [{ kind: "text", text: message.text }];
  const tools: readonly TurnPart[] = message.toolCalls.length === 0 ? [] : [{ kind: "tools", calls: message.toolCalls }];
  return [...text, ...tools];
}

/** Two pieces of prose in a row read as paragraphs. */
function appendPart(parts: readonly TurnPart[], next: TurnPart): readonly TurnPart[] {
  const last = parts.at(-1);
  if (last?.kind === "text" && next.kind === "text") return [...parts.slice(0, -1), { kind: "text", text: `${last.text}${PART_SEPARATOR}${next.text}` }];
  if (last?.kind === "tools" && next.kind === "tools") return [...parts.slice(0, -1), { kind: "tools", calls: [...last.calls, ...next.calls] }];
  return [...parts, next];
}

const roleOf = (message: AiMessage): Turn["role"] => {
  if (message.role === "assistant") return "assistant";
  return isCandidatePrompt(message) ? "user" : "request";
};

/** The tool's answers between two prompts read as one reply, its prose and its tool calls in the order they came. */
export function turnsOf(session: Pick<AiSession, "messages">): readonly Turn[] {
  return session.messages.reduce<readonly Turn[]>((turns, message) => {
    const last = turns.at(-1);
    if (message.role === "assistant" && last?.role === "assistant") {
      return [...turns.slice(0, -1), { ...last, at: last.at ?? message.at, parts: partsOf(message).reduce(appendPart, last.parts) }];
    }
    return [...turns, { role: roleOf(message), at: message.at, parts: partsOf(message) }];
  }, []);
}

/** `?shown=80` after two "Load more"; anything else is the first page. */
export function shownOf(raw: unknown): number {
  const number = typeof raw === "string" && /^\d+$/.test(raw) ? Number(raw) : Number.NaN;
  return Number.isNaN(number) || number < PROMPTS_PAGE ? PROMPTS_PAGE : number;
}

/** Every turn up to the `shown`th prompt of the candidate's and that prompt's reply, over the sessions in order. */
export function conversationPage(sessions: ReadonlyArray<{ readonly index: number; readonly session: AiSession }>, shown: number): ConversationPage {
  const all = sessions.map(({ index, session }) => ({ index, session, turns: turnsOf(session) }));
  const numbered = all.reduce<{ readonly seen: number; readonly kept: readonly ShownSession[] }>(
    (state, item) => {
      const counted = item.turns.reduce<{ readonly seen: number; readonly turns: readonly Turn[] }>(
        (inner, turn) => {
          const seen = turn.role === "user" ? inner.seen + 1 : inner.seen;
          return { seen, turns: seen <= shown ? [...inner.turns, turn] : inner.turns };
        },
        { seen: state.seen, turns: [] },
      );
      const kept = counted.turns.length === 0 ? state.kept : [...state.kept, { ...item, turns: counted.turns }];
      return { seen: counted.seen, kept };
    },
    { seen: 0, kept: [] },
  );
  return { sessions: numbered.kept, remaining: Math.max(0, numbered.seen - shown) };
}

/** The turn's prose, for the Show more decision. */
export const turnText = (turn: Pick<Turn, "parts">) => turn.parts.flatMap((part) => (part.kind === "text" ? [part.text] : [])).join(PART_SEPARATOR);

/** "9:33 AM" when the tool logged a time (the session's line above says the day and the zone). */
export const turnTime = (turn: Pick<Turn, "at">): string | null => (turn.at === null ? null : formatTime(turn.at));

/** The folded line of a tool block: the call's name when it is one, else "3 tool calls". */
export function toolsSummary(calls: readonly AiToolCall[]): string {
  return calls.length === 1 ? (calls[0]?.name ?? toolCallsText(1)) : toolCallsText(calls.length);
}

/** True when the text would run past MAX_VISIBLE_LINES: by its line breaks or by its length. */
export function isLongText(text: string): boolean {
  return text.split("\n").length > MAX_VISIBLE_LINES || text.length > MAX_VISIBLE_LINES * CHARS_PER_LINE;
}
