/** What every tool parser shares: the session file shape, text cutting and masking, JSON lines, times and tool call inputs. Pure. */
import { z } from "zod";
import { redactPrefix } from "../../capture/redact.ts";
import { type AiMessage, type AiToolCall, MAX_MESSAGE_CHARS } from "../schema.ts";

/** One file out of the ai-sessions tarball: its path inside the archive and its text. */
export interface SessionFile {
  readonly path: string;
  readonly content: string;
}

/** Marks a text cut at MAX_MESSAGE_CHARS. */
export const TRUNCATION_MARKER = " […]";
/** A tool call's input is a summary, not the whole edit: one line of a terminal, not a file. */
export const MAX_TOOL_INPUT_CHARS = 1_000;
const MS_PER_SECOND = 1_000;
/** Epoch values below this are seconds, not milliseconds (the year 2001 in milliseconds). */
const EPOCH_SECONDS_LIMIT = 1_000_000_000_000;

/** Cuts `text` to `max` characters with the marker at its end; shorter texts stay as they are. */
export function cutText(text: string, max: number = MAX_MESSAGE_CHARS): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - TRUNCATION_MARKER.length)}${TRUNCATION_MARKER}`;
}

export interface JsonLines {
  readonly records: readonly unknown[];
  /** Lines that were not JSON (a cut off last line of a session still being written). */
  readonly badLines: number;
}

/**
 * The text as stored: secrets masked (lib/capture/redact.ts), cut to `max`. A candidate's prompts and
 * their tools' inputs hold keys as often as their terminal does.
 */
const storedText = (text: string, max: number = MAX_MESSAGE_CHARS): string => cutText(redactPrefix(text, max), max);

/** Every parsable JSON object of a JSON lines file, blank lines skipped. Linear: each record is appended once. */
export function jsonLines(content: string): JsonLines {
  const records: unknown[] = [];
  let badLines = 0;
  for (const line of content.split("\n")) {
    if (line.trim() === "") continue;
    try {
      records.push(JSON.parse(line));
    } catch {
      badLines += 1;
    }
  }
  return { records, badLines };
}

const isoSchema = z.iso.datetime({ offset: true });

/** An ISO time from what a tool logged: an ISO string, or an epoch in seconds or milliseconds. Null for anything else. */
export function isoOrNull(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    const ms = value < EPOCH_SECONDS_LIMIT ? value * MS_PER_SECOND : value;
    return new Date(ms).toISOString();
  }
  if (typeof value !== "string") return null;
  const parsed = isoSchema.safeParse(value);
  return parsed.success ? new Date(parsed.data).toISOString() : null;
}

/** Keys whose value says what a tool call did, in the order a reviewer wants them. */
const COMMAND_KEYS = ["command", "cmd"] as const;
const DETAIL_KEYS = ["file_path", "path", "pattern", "query", "url", "description", "prompt"] as const;

/** Codex shells are logged as ["bash", "-lc", "ls -la"]: the last element is the command line. */
function commandLine(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (Array.isArray(value) && value.every((part) => typeof part === "string")) return value.at(-1) ?? null;
  return null;
}

/**
 * A tool call's input as one line: the command for a shell, the path (and pattern, query, ...) for
 * other tools, otherwise the input's JSON. Secrets masked, always cut to MAX_TOOL_INPUT_CHARS.
 */
export function toolCallInput(input: unknown): string {
  return storedText(toolCallLine(input), MAX_TOOL_INPUT_CHARS);
}

function toolCallLine(input: unknown): string {
  if (typeof input === "string") return input;
  if (input === null || typeof input !== "object" || Array.isArray(input)) return JSON.stringify(input) ?? "";
  const record = input as Readonly<Record<string, unknown>>;
  const command = COMMAND_KEYS.map((key) => commandLine(record[key])).find((line) => line !== null && line !== "");
  if (command !== undefined && command !== null) return command;
  const details = DETAIL_KEYS.flatMap((key) => {
    const line = commandLine(record[key]);
    return line === null || line === "" ? [] : [`${key}: ${line}`];
  });
  return details.length === 0 ? JSON.stringify(record) : details.join(" · ");
}

export function toolCall(name: unknown, input: unknown): AiToolCall {
  return { name: typeof name === "string" && name !== "" ? name : "tool", input: toolCallInput(input) };
}

export function message(role: AiMessage["role"], at: string | null, text: string, toolCalls: readonly AiToolCall[] = []): AiMessage {
  return { role, at, text: storedText(text), toolCalls: [...toolCalls] };
}

/** The file name without its folder and extension: the session id when the tool logs none. */
export function fileStem(path: string): string {
  const name = path.split("/").at(-1) ?? path;
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(0, dot) : name;
}

/** Groups each session's prompts by id in one pass (the history files): linear, unlike a Map rebuilt per entry. */
export function promptsBySession<T>(entries: readonly T[], read: (entry: T) => { readonly id: string; readonly message: AiMessage } | null): ReadonlyMap<string, readonly AiMessage[]> {
  const bySession = new Map<string, AiMessage[]>();
  for (const entry of entries) {
    const prompt = read(entry);
    if (prompt === null) continue;
    const messages = bySession.get(prompt.id);
    if (messages === undefined) bySession.set(prompt.id, [prompt.message]);
    else messages.push(prompt.message);
  }
  return bySession;
}

/** Adds a tool call to the last reply, or starts a reply of its own when the model called a tool before saying anything. Appends in place: linear. */
export function appendToolCall(messages: AiMessage[], at: string | null, call: AiToolCall): void {
  const last = messages.at(-1);
  if (last !== undefined && last.role === "assistant") messages[messages.length - 1] = { ...last, toolCalls: [...last.toolCalls, call] };
  else messages.push(message("assistant", at, "", [call]));
}

/** The earliest logged time of the messages, null when none carries one. */
export function earliestTime(messages: readonly AiMessage[]): string | null {
  const times = messages.map((item) => item.at).filter((at): at is string => at !== null);
  return times.length === 0 ? null : times.reduce((first, at) => (at < first ? at : first));
}

const WHITESPACE_ONLY = /^\s*$/;

/** A reply or prompt with no words (only a tool call, only whitespace) when `toolCalls` is empty too is nothing to show. */
export function isEmptyMessage(item: AiMessage): boolean {
  return WHITESPACE_ONLY.test(item.text) && item.toolCalls.length === 0;
}
