/**
 * Live activity's "AI writes": the file changes the AI tools made themselves, read from their own logs
 * (the tool calls in lib/ai-prompts): Claude Code's Write / Edit / MultiEdit, Codex's apply_patch (also
 * when it runs through its shell), and the file tools of Copilot. Pure.
 */
import type { AiSession, AiToolCall } from "../ai-prompts/schema.ts";

/** Tool names that write a file, lower case. */
const WRITE_TOOLS: ReadonlySet<string> = new Set([
  "write",
  "edit",
  "multiedit",
  "notebookedit",
  "apply_patch",
  "create",
  "create_file",
  "write_file",
  "edit_file",
  "str_replace_editor",
  "str_replace_based_edit_tool",
  "replace",
]);
/** The file a patch names, up to the line's end: a real newline, or an escaped one when the patch sits inside a quoted call ("exec" in Codex 0.16x). */
const PATCH_FILE = /\*\*\* (?:Add|Update|Delete) File: (.+?)(?=\\n|\n|"|$)/gm;
const PATCH_START = "*** Begin Patch";
/** toolCallInput (lib/ai-prompts/parse/common.ts) writes "file_path: <path> · ...". */
const PATH_FIELD = /(?:^|· )(?:file_path|path): ([^·\n]+?)(?:\s+·|$)/;
/** The workspace's repo folders: /vercel/sandbox/<challenge>/; rows show paths inside the repo. */
const REPO_PREFIX = /^\/vercel\/sandbox\/[^/]+\//;

export interface AiWrite {
  readonly key: string;
  readonly at: string;
  readonly tool: AiSession["tool"];
  readonly call: string;
  readonly paths: readonly string[];
}

export const isWriteCall = (call: AiToolCall): boolean => WRITE_TOOLS.has(call.name.toLowerCase()) || call.input.includes(PATCH_START);

const inRepo = (path: string) => path.trim().replace(REPO_PREFIX, "");

/** The files a write call names: the patch's files, or the path field. */
export function writtenPaths(call: AiToolCall): readonly string[] {
  const patched = [...call.input.matchAll(PATCH_FILE)].map((match) => inRepo(match[1] ?? "")).filter((path) => path !== "");
  if (patched.length > 0) return [...new Set(patched)];
  const field = PATH_FIELD.exec(call.input)?.[1];
  return field === undefined ? [] : [inRepo(field)];
}

/** Every write call with a time, over all sessions. */
export function aiWritesOf(sessions: readonly AiSession[]): readonly AiWrite[] {
  return sessions.flatMap((session) =>
    session.messages.flatMap((message, messageIndex) =>
      message.role !== "assistant" || message.at === null
        ? []
        : message.toolCalls.flatMap((call, callIndex) =>
            isWriteCall(call) && message.at !== null
              ? [{ key: `${session.tool}:${session.sessionId}:${messageIndex}:${callIndex}`, at: message.at, tool: session.tool, call: call.name, paths: writtenPaths(call) }]
              : [],
          ),
    ),
  );
}
