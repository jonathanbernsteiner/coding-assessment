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
import { appendToolCall, earliestTime, fileStem, isEmptyMessage, isoOrNull, jsonLines, message, promptsBySession, type SessionFile, toolCall } from "./common.ts";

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

/**
 * One rollout file's conversation, built in one pass (linear: each message is appended once, and the
 * typed prompts are kept in a set to spot a prompt logged both ways).
 */
class Conversation {
  readonly messages: AiMessage[] = [];
  /** True once an event_msg user_message was seen: then the typed prompts come from events, not response items. */
  private hasPromptEvents = false;
  private readonly prompts = new Set<string>();

  private addPrompt(at: string | null, text: string): void {
    const prompt = message("user", at, text);
    this.messages.push(prompt);
    this.prompts.add(prompt.text);
  }

  /** A reply, unless the same text is the last reply already (logged as an event and as an item). */
  private addReply(at: string | null, text: string): void {
    const last = this.messages.at(-1);
    const reply = message("assistant", at, text);
    if (last !== undefined && last.role === "assistant" && last.text === reply.text) return;
    this.messages.push(reply);
  }

  event(at: string | null, kind: string, text: string | undefined): void {
    if (text === undefined || text.trim() === "") return;
    if (kind === "user_message") {
      // A prompt logged both ways: keep the one from the response item already there.
      if (!this.prompts.has(message("user", at, text).text)) this.addPrompt(at, text);
      this.hasPromptEvents = true;
    } else if (kind === "agent_message") this.addReply(at, text);
  }

  item(at: string | null, item: z.infer<typeof responseItem>): void {
    if (item.type === "message") {
      const payload = item as z.infer<typeof messageItem>;
      const text = textOf(payload);
      if (text.trim() === "") return;
      if (payload.role === "user" && !INJECTED_TEXT.test(text) && !this.hasPromptEvents) this.addPrompt(at, text);
      else if (payload.role === "assistant") this.addReply(at, text);
    } else if (item.type === "function_call") {
      const call = item as z.infer<typeof functionCallItem>;
      appendToolCall(this.messages, at, toolCall(call.name, callInput(call.arguments)));
    } else if (item.type === "custom_tool_call") {
      const call = item as z.infer<typeof customToolItem>;
      appendToolCall(this.messages, at, toolCall(call.name, callInput(call.input)));
    } else if (item.type === "local_shell_call") appendToolCall(this.messages, at, toolCall("shell", (item as z.infer<typeof shellItem>).action));
  }

  line(entry: Line): void {
    if (entry.type === "session_meta") return;
    const at = isoOrNull(entry.timestamp);
    if (entry.type === "event_msg") this.event(at, entry.payload.type, entry.payload.message);
    else this.item(at, entry.payload);
  }
}

function conversationOf(lines: readonly Line[]): readonly AiMessage[] {
  const conversation = new Conversation();
  for (const entry of lines) conversation.line(entry);
  return conversation.messages;
}

/** The session in one rollout file; null when it holds no conversation. */
export function parseCodexSession(file: SessionFile): AiSession | null {
  const { records } = jsonLines(file.content);
  const lines = records.map((record) => line.safeParse(record)).flatMap((parsed) => (parsed.success ? [parsed.data] : []));
  const shown = conversationOf(lines).filter((item) => !isEmptyMessage(item));
  if (shown.length === 0) return null;
  const meta = lines.find((entry): entry is z.infer<typeof metaLine> => entry.type === "session_meta");
  const sessionId = meta?.payload.id ?? fileStem(file.path);
  return { tool: TOOL, sessionId, startedAt: isoOrNull(meta?.payload.timestamp) ?? earliestTime(shown), messages: [...shown] };
}

/** The prompts of history.jsonl grouped by session, only for sessions without a rollout file. */
export function parseCodexHistory(file: SessionFile, knownSessionIds: ReadonlySet<string>): readonly AiSession[] {
  const { records } = jsonLines(file.content);
  const entries = records.map((record) => historyLine.safeParse(record)).flatMap((parsed) => (parsed.success ? [parsed.data] : []));
  const bySession = promptsBySession(entries, (entry) => {
    const id = entry.session_id ?? fileStem(file.path);
    return knownSessionIds.has(id) || entry.text.trim() === "" ? null : { id, message: message("user", isoOrNull(entry.ts), entry.text) };
  });
  return [...bySession].map(([sessionId, messages]) => ({ tool: TOOL, sessionId, startedAt: earliestTime(messages), messages: [...messages] }));
}
