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
  readonly lines: string[];
  readonly toolCalls: AiToolCall[];
}

function noteCall(note: string): AiToolCall | null {
  const edit = APPLIED_EDIT.exec(note);
  if (edit !== null) return { name: "edit", input: edit[1] ?? "" };
  const commit = COMMIT_NOTE.exec(note);
  if (commit !== null) return { name: "commit", input: `${commit[1]} ${commit[2]}` };
  return null;
}

/** The chat history read line by line, in one pass (linear: each line and message is appended once). */
class ChatHistory {
  readonly sessions: AiSession[] = [];
  private startedAt: string | null = null;
  private messages: AiMessage[] = [];
  private draft: Draft | null = null;

  private closeDraft(): void {
    if (this.draft === null) return;
    const next = message(this.draft.role, null, this.draft.lines.join("\n").trim(), this.draft.toolCalls);
    if (!isEmptyMessage(next)) this.messages.push(next);
    this.draft = null;
  }

  closeSession(): void {
    this.closeDraft();
    if (this.messages.length > 0) {
      this.sessions.push({ tool: TOOL, sessionId: `aider-${this.sessions.length + 1}`, startedAt: this.startedAt ?? earliestTime(this.messages), messages: this.messages });
    }
    this.startedAt = null;
    this.messages = [];
  }

  private startDraft(role: AiMessage["role"], line: string): void {
    this.closeDraft();
    this.draft = { role, lines: [line], toolCalls: [] };
  }

  private note(text: string): void {
    // A note is Aider answering: the prompt before it is complete.
    if (this.draft?.role === "user") this.closeDraft();
    const call = noteCall(text);
    if (call === null) return;
    this.draft ??= { role: "assistant", lines: [], toolCalls: [] };
    this.draft.toolCalls.push(call);
  }

  line(line: string): void {
    const start = SESSION_START.exec(line);
    if (start !== null) {
      this.closeSession();
      this.startedAt = aiderTime(start[1] ?? "");
      return;
    }
    const prompt = PROMPT_LINE.exec(line);
    if (prompt !== null) {
      const text = prompt[1] ?? "";
      if (this.draft?.role === "user") this.draft.lines.push(text);
      else this.startDraft("user", text);
      return;
    }
    const note = NOTE_LINE.exec(line);
    if (note !== null) this.note(note[1] ?? "");
    else if (this.draft?.role === "assistant") this.draft.lines.push(line);
    // Text after a prompt is the model's reply.
    else if (line.trim() !== "") this.startDraft("assistant", line);
  }
}

/** Every run in the chat history, in order; empty when nothing was said. */
export function parseAiderChatHistory(file: SessionFile): readonly AiSession[] {
  const history = new ChatHistory();
  for (const line of file.content.split("\n")) history.line(line);
  history.closeSession();
  return history.sessions;
}

/** The typed prompts of .aider.input.history as one session, when the chat history is missing. Linear: a prompt's lines are joined once. */
export function parseAiderInputHistory(file: SessionFile): AiSession | null {
  const prompts: { readonly at: string | null; readonly lines: string[] }[] = [];
  let at: string | null = null;
  for (const line of file.content.split("\n")) {
    const time = INPUT_TIME.exec(line);
    if (time !== null) {
      at = aiderTime(time[1] ?? "");
      continue;
    }
    const text = INPUT_TEXT.exec(line);
    if (text === null) continue;
    const last = prompts.at(-1);
    // Lines of one prompt follow each other under one time line.
    if (last !== undefined && last.at === at && at !== null) last.lines.push(text[1] ?? "");
    else prompts.push({ at, lines: [text[1] ?? ""] });
  }
  const messages = prompts.map((prompt) => message("user", prompt.at, prompt.lines.join("\n")));
  const shown = messages.filter((item) => !isEmptyMessage(item));
  if (shown.length === 0) return null;
  return { tool: TOOL, sessionId: "aider-input-history", startedAt: earliestTime(shown), messages: [...shown] };
}
