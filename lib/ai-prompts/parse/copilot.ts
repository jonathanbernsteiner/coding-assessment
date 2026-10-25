/**
 * Copilot CLI keeps one folder per session under ~/.copilot/session-state/<sessionId>/ with
 * events.jsonl as the full history: lines {type, data, id, timestamp} with the types user.message,
 * assistant.message (content, toolRequests), tool.execution_start / tool.execution_complete,
 * assistant.reasoning, session.start and more. GitHub does not document the file; this parser was
 * written from community format notes (toolpath-copilot, github-copilot-sessions) and accepts the
 * payload inline or under data, and the usual key spellings. Pure.
 */
import { z } from "zod";
import type { AiMessage, AiSession, AiToolCall } from "../schema.ts";
import { earliestTime, isEmptyMessage, isoOrNull, jsonLines, message, type SessionFile, toolCall } from "./common.ts";

const TOOL = "copilot";
const USER_EVENT = /^user[._]message$/i;
const ASSISTANT_EVENT = /^assistant[._]message$/i;
const TOOL_START_EVENT = /^tool[._]execution[._]start$/i;
/** Lines are inside .copilot/session-state/<sessionId>/events.jsonl */
const SESSION_FOLDER = /session-state\/([^/]+)\//;

const payload = z.object({
  content: z.unknown().optional(),
  message: z.unknown().optional(),
  text: z.unknown().optional(),
  toolRequests: z.array(z.object({ name: z.string().optional(), toolName: z.string().optional(), arguments: z.unknown().optional(), input: z.unknown().optional() })).optional(),
  toolName: z.string().optional(),
  name: z.string().optional(),
  arguments: z.unknown().optional(),
  input: z.unknown().optional(),
});
type Payload = z.infer<typeof payload>;

const eventLine = z.object({
  type: z.string(),
  timestamp: z.unknown().optional(),
  data: payload.optional(),
}).and(payload);
type EventLine = z.infer<typeof eventLine>;

/** The event's payload: under data when nested, else the line itself. */
const payloadOf = (line: EventLine): Payload => line.data ?? line;

function textOf(data: Payload): string {
  const raw = data.content ?? data.message ?? data.text;
  if (typeof raw === "string") return raw;
  if (Array.isArray(raw)) return raw.map((part) => (typeof part === "string" ? part : typeof part?.text === "string" ? part.text : "")).join("\n");
  return "";
}

function requestedCalls(data: Payload): readonly AiToolCall[] {
  return (data.toolRequests ?? []).map((request) => toolCall(request.name ?? request.toolName, request.arguments ?? request.input));
}

function withToolCall(messages: readonly AiMessage[], at: string | null, call: AiToolCall): readonly AiMessage[] {
  const last = messages.at(-1);
  if (last !== undefined && last.role === "assistant") return [...messages.slice(0, -1), { ...last, toolCalls: [...last.toolCalls, call] }];
  return [...messages, message("assistant", at, "", [call])];
}

function foldLine(messages: readonly AiMessage[], line: EventLine): readonly AiMessage[] {
  const at = isoOrNull(line.timestamp);
  const data = payloadOf(line);
  if (USER_EVENT.test(line.type)) {
    const text = textOf(data);
    return text.trim() === "" ? messages : [...messages, message("user", at, text)];
  }
  if (ASSISTANT_EVENT.test(line.type)) {
    const reply = message("assistant", at, textOf(data), requestedCalls(data));
    return isEmptyMessage(reply) ? messages : [...messages, reply];
  }
  if (TOOL_START_EVENT.test(line.type)) {
    const call = toolCall(data.toolName ?? data.name, data.arguments ?? data.input);
    const last = messages.at(-1);
    // The start event repeats a call the assistant.message already announced.
    const isAnnounced = last?.role === "assistant" && last.toolCalls.some((known) => known.name === call.name && known.input === call.input);
    return isAnnounced ? messages : withToolCall(messages, at, call);
  }
  return messages;
}

/** The session in one events file; null when it holds no conversation. */
export function parseCopilotSession(file: SessionFile): AiSession | null {
  const { records } = jsonLines(file.content);
  const lines = records.map((record) => eventLine.safeParse(record)).flatMap((parsed) => (parsed.success ? [parsed.data] : []));
  const messages = lines.reduce(foldLine, []);
  if (messages.length === 0) return null;
  const sessionId = SESSION_FOLDER.exec(file.path)?.[1] ?? file.path;
  return { tool: TOOL, sessionId, startedAt: earliestTime(messages), messages: [...messages] };
}
