/**
 * Aider writes Markdown into the repo folder: .aider.chat.history.md starts every run with
 * "# aider chat started at <local time>", logs the candidate's prompts as "#### " headings, the
 * model's reply as plain text under them, and its own notes as "> " quotes ("> Applied edit to
 * app/main.py", "> Tokens: ..."). .aider.input.history keeps every typed prompt under a "# <time>"
 * line as "+<text>" lines: the fallback when the chat history is missing. Pure.
 */
import type { AiMessage, AiSession, AiToolCall } from "../schema.ts";
import { earliestTime, isEmptyMessage, isoOrNull, message, type SessionFile } from "./common.ts";

const TOOL = "aider";
const SESSION_START = /^# aider chat started at (.+)$/;
const PROMPT_LINE = /^#### ?(.*)$/;
const NOTE_LINE = /^> ?(.*)$/;
const APPLIED_EDIT = /^Applied edit to (.+)$/;
const COMMIT_NOTE = /^Commit ([0-9a-f]{7,}) (.+)$/;
const INPUT_TIME = /^# (.+)$/;
const INPUT_TEXT = /^\+(.*)$/;

/** "2026-10-24 13:25:01" as the tool writes it (UTC in the workspace), or null for anything else. */
function aiderTime(raw: string): string | null {
  const match = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})(?:\.\d+)?$/.exec(raw.trim());
  return match === null ? null : isoOrNull(`${match[1]}T${match[2]}Z`);
}

interface Draft {
  readonly role: AiMessage["role"];
  readonly lines: readonly string[];
  readonly toolCalls: readonly AiToolCall[];
}

interface Fold {
  readonly sessions: readonly AiSession[];
  readonly startedAt: string | null;
  readonly messages: readonly AiMessage[];
  readonly draft: Draft | null;
}

const EMPTY: Fold = { sessions: [], startedAt: null, messages: [], draft: null };

function closeDraft(state: Fold): Fold {
  if (state.draft === null) return state;
  const next = message(state.draft.role, null, state.draft.lines.join("\n").trim(), state.draft.toolCalls);
  return { ...state, messages: isEmptyMessage(next) ? state.messages : [...state.messages, next], draft: null };
}

function closeSession(state: Fold): Fold {
  const closed = closeDraft(state);
  if (closed.messages.length === 0) return { ...closed, startedAt: null, messages: [] };
  const session: AiSession = { tool: TOOL, sessionId: `aider-${closed.sessions.length + 1}`, startedAt: closed.startedAt ?? earliestTime(closed.messages), messages: [...closed.messages] };
  return { ...closed, sessions: [...closed.sessions, session], startedAt: null, messages: [] };
}

function noteCall(note: string): AiToolCall | null {
  const edit = APPLIED_EDIT.exec(note);
  if (edit !== null) return { name: "edit", input: edit[1] ?? "" };
  const commit = COMMIT_NOTE.exec(note);
  if (commit !== null) return { name: "commit", input: `${commit[1]} ${commit[2]}` };
  return null;
}

function foldLine(state: Fold, line: string): Fold {
  const start = SESSION_START.exec(line);
  if (start !== null) return { ...closeSession(state), startedAt: aiderTime(start[1] ?? "") };
  const prompt = PROMPT_LINE.exec(line);
  if (prompt !== null) {
    const text = prompt[1] ?? "";
    if (state.draft?.role === "user") return { ...state, draft: { ...state.draft, lines: [...state.draft.lines, text] } };
    return { ...closeDraft(state), draft: { role: "user", lines: [text], toolCalls: [] } };
  }
  const note = NOTE_LINE.exec(line);
  if (note !== null) {
    // A note is Aider answering: the prompt before it is complete.
    const base = state.draft?.role === "user" ? closeDraft(state) : state;
    const call = noteCall(note[1] ?? "");
    if (call === null) return base;
    const draft: Draft = base.draft ?? { role: "assistant", lines: [], toolCalls: [] };
    return { ...base, draft: { ...draft, toolCalls: [...draft.toolCalls, call] } };
  }
  if (state.draft?.role === "assistant") return { ...state, draft: { ...state.draft, lines: [...state.draft.lines, line] } };
  if (line.trim() === "") return state;
  // Text after a prompt is the model's reply.
  return { ...closeDraft(state), draft: { role: "assistant", lines: [line], toolCalls: [] } };
}

/** Every run in the chat history, in order; empty when nothing was said. */
export function parseAiderChatHistory(file: SessionFile): readonly AiSession[] {
  return closeSession(file.content.split("\n").reduce(foldLine, EMPTY)).sessions;
}

interface InputFold {
  readonly messages: readonly AiMessage[];
  readonly at: string | null;
}

/** The typed prompts of .aider.input.history as one session, when the chat history is missing. */
export function parseAiderInputHistory(file: SessionFile): AiSession | null {
  const { messages } = file.content.split("\n").reduce<InputFold>(
    (state, line) => {
      const time = INPUT_TIME.exec(line);
      if (time !== null) return { ...state, at: aiderTime(time[1] ?? "") };
      const text = INPUT_TEXT.exec(line);
      if (text === null) return state;
      const last = state.messages.at(-1);
      // Lines of one prompt follow each other under one time line.
      if (last !== undefined && last.at === state.at && state.at !== null) {
        return { ...state, messages: [...state.messages.slice(0, -1), message("user", last.at, `${last.text}\n${text[1] ?? ""}`)] };
      }
      return { ...state, messages: [...state.messages, message("user", state.at, text[1] ?? "")] };
    },
    { messages: [], at: null },
  );
  const shown = messages.filter((item) => !isEmptyMessage(item));
  if (shown.length === 0) return null;
  return { tool: TOOL, sessionId: "aider-input-history", startedAt: earliestTime(shown), messages: [...shown] };
}
