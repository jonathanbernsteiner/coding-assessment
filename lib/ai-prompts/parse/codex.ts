/**
 * Codex writes one rollout per session under ~/.codex/sessions/YYYY/MM/DD/rollout-<time>-<id>.jsonl.
 * Each line is {timestamp, type, payload}: session_meta (the id), response_item (messages with
 * input_text or output_text content, function_call with name and JSON arguments, their outputs,
 * reasoning) and event_msg (user_message and agent_message as typed and shown). Codex also logs the
 * environment it gives the model as user messages wrapped in tags; those are not the candidate's.
 * ~/.codex/history.jsonl keeps every typed prompt with its session_id: the fallback. Pure.
 */
import { z } from "zod";
import type { AiMessage, AiSession } from "../schema.ts";
import { earliestTime, fileStem, isEmptyMessage, isoOrNull, jsonLines, message, type SessionFile, toolCall } from "./common.ts";

const TOOL = "codex";
/** Context Codex puts into the conversation itself (the shell, the repo, its instructions), never typed by the candidate. */
const INJECTED_TEXT = /^\s*<(environment_context|user_instructions|permissions_instructions|turn_aborted|AGENTS\.md)/;

const contentPart = z.object({ type: z.string(), text: z.string().optional() });
const messageItem = z.object({ type: z.literal("message"), role: z.string(), content: z.array(contentPart) });
const functionCallItem = z.object({ type: z.literal("function_call"), name: z.string(), arguments: z.unknown() });
const customToolItem = z.object({ type: z.literal("custom_tool_call"), name: z.string(), input: z.unknown() });
const shellItem = z.object({ type: z.literal("local_shell_call"), action: z.unknown() });
const otherItem = z.object({ type: z.string() }).passthrough();
const responseItem = z.union([messageItem, functionCallItem, customToolItem, shellItem, otherItem]);

const metaLine = z.object({ type: z.literal("session_meta"), payload: z.object({ id: z.string().optional(), timestamp: z.unknown().optional() }) });
const itemLine = z.object({ type: z.literal("response_item"), timestamp: z.unknown().optional(), payload: responseItem });
const eventLine = z.object({ type: z.literal("event_msg"), timestamp: z.unknown().optional(), payload: z.object({ type: z.string(), message: z.string().optional() }) });
const line = z.union([metaLine, itemLine, eventLine]);
type Line = z.infer<typeof line>;

const historyLine = z.object({ session_id: z.string().optional(), ts: z.unknown().optional(), text: z.string() });

/** Function call arguments are a JSON string; a shell action carries its command array. */
function callInput(raw: unknown): unknown {
  if (typeof raw !== "string") return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

function textOf(item: z.infer<typeof messageItem>): string {
  return item.content.map((part) => part.text ?? "").filter((text) => text !== "").join("\n");
}

/** Adds a tool call to the last reply, or starts a reply of its own when the model called a tool before saying anything. */
function withToolCall(messages: readonly AiMessage[], at: string | null, name: string, input: unknown): readonly AiMessage[] {
  const last = messages.at(-1);
  const call = toolCall(name, input);
  if (last !== undefined && last.role === "assistant") return [...messages.slice(0, -1), { ...last, toolCalls: [...last.toolCalls, call] }];
  return [...messages, message("assistant", at, "", [call])];
}

interface Fold {
  readonly messages: readonly AiMessage[];
  /** True once an event_msg user_message was seen: then the typed prompts come from events, not response items. */
  readonly hasPromptEvents: boolean;
}

function foldEvent(state: Fold, at: string | null, kind: string, text: string | undefined): Fold {
  if (kind === "user_message" && text !== undefined && text.trim() !== "") {
    // A prompt logged both ways: keep the one from the response item already there.
    const duplicate = state.messages.some((item) => item.role === "user" && item.text === text);
    const messages = duplicate ? state.messages : [...state.messages, message("user", at, text)];
    return { messages, hasPromptEvents: true };
  }
  if (kind === "agent_message" && text !== undefined && text.trim() !== "") {
    const last = state.messages.at(-1);
    if (last !== undefined && last.role === "assistant" && last.text === text) return state;
    return { ...state, messages: [...state.messages, message("assistant", at, text)] };
  }
  return state;
}

function foldItem(state: Fold, at: string | null, item: z.infer<typeof responseItem>): Fold {
  if (item.type === "message") {
    const payload = item as z.infer<typeof messageItem>;
    const text = textOf(payload);
    if (text.trim() === "") return state;
    if (payload.role === "user") {
      if (INJECTED_TEXT.test(text) || state.hasPromptEvents) return state;
      return { ...state, messages: [...state.messages, message("user", at, text)] };
    }
    if (payload.role !== "assistant") return state;
    const last = state.messages.at(-1);
    if (last !== undefined && last.role === "assistant" && last.text === text) return state;
    return { ...state, messages: [...state.messages, message("assistant", at, text)] };
  }
  if (item.type === "function_call") {
    const call = item as z.infer<typeof functionCallItem>;
    return { ...state, messages: withToolCall(state.messages, at, call.name, callInput(call.arguments)) };
  }
  if (item.type === "custom_tool_call") {
    const call = item as z.infer<typeof customToolItem>;
    return { ...state, messages: withToolCall(state.messages, at, call.name, callInput(call.input)) };
  }
  if (item.type === "local_shell_call") return { ...state, messages: withToolCall(state.messages, at, "shell", (item as z.infer<typeof shellItem>).action) };
  return state;
}

function foldLine(state: Fold, entry: Line): Fold {
  if (entry.type === "session_meta") return state;
  const at = isoOrNull(entry.timestamp);
  if (entry.type === "event_msg") return foldEvent(state, at, entry.payload.type, entry.payload.message);
  return foldItem(state, at, entry.payload);
}

/** The session in one rollout file; null when it holds no conversation. */
export function parseCodexSession(file: SessionFile): AiSession | null {
  const { records } = jsonLines(file.content);
  const lines = records.map((record) => line.safeParse(record)).flatMap((parsed) => (parsed.success ? [parsed.data] : []));
  const { messages } = lines.reduce(foldLine, { messages: [], hasPromptEvents: false });
  const shown = messages.filter((item) => !isEmptyMessage(item));
  if (shown.length === 0) return null;
  const meta = lines.find((entry): entry is z.infer<typeof metaLine> => entry.type === "session_meta");
  const sessionId = meta?.payload.id ?? fileStem(file.path);
  return { tool: TOOL, sessionId, startedAt: isoOrNull(meta?.payload.timestamp) ?? earliestTime(shown), messages: [...shown] };
}

/** The prompts of history.jsonl grouped by session, only for sessions without a rollout file. */
export function parseCodexHistory(file: SessionFile, knownSessionIds: ReadonlySet<string>): readonly AiSession[] {
  const { records } = jsonLines(file.content);
  const entries = records.map((record) => historyLine.safeParse(record)).flatMap((parsed) => (parsed.success ? [parsed.data] : []));
  const bySession = entries.reduce<ReadonlyMap<string, readonly AiMessage[]>>((map, entry) => {
    const id = entry.session_id ?? fileStem(file.path);
    if (knownSessionIds.has(id) || entry.text.trim() === "") return map;
    return new Map([...map, [id, [...(map.get(id) ?? []), message("user", isoOrNull(entry.ts), entry.text)]]]);
  }, new Map());
  return [...bySession].map(([sessionId, messages]) => ({ tool: TOOL, sessionId, startedAt: earliestTime(messages), messages: [...messages] }));
}
