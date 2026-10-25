/**
 * Routes every file of the ai-sessions archive to its tool's parser by path and gathers the sessions.
 * A file a parser cannot read is listed in `unreadable` and never stops the others. Pure.
 */
import { errorMessage } from "../../log.ts";
import type { AiSession } from "../schema.ts";
import { parseAiderChatHistory, parseAiderInputHistory } from "./aider.ts";
import { parseClaudeCodeHistory, parseClaudeCodeSession } from "./claude-code.ts";
import { parseCodexHistory, parseCodexSession } from "./codex.ts";
import type { SessionFile } from "./common.ts";
import { parseCopilotSession } from "./copilot.ts";

export interface ParsedSessions {
  readonly sessions: readonly AiSession[];
  /** "<path>: <why>" for every file that could not be parsed. */
  readonly unreadable: readonly string[];
}

/** Where each tool writes inside the archive (paths relative to the sandbox home, the Aider files relative to the repo). */
export const SESSION_FILE_PATTERNS = {
  claudeCodeSession: /^\.claude\/projects\/.+\.jsonl$/,
  claudeCodeHistory: /^\.claude\/history\.jsonl$/,
  codexSession: /^\.codex\/sessions\/.+\.jsonl$/,
  codexHistory: /^\.codex\/history\.jsonl$/,
  copilotSession: /^\.copilot\/session-state\/.+\.jsonl$/,
  aiderChat: /(^|\/)\.aider\.chat\.history\.md$/,
  aiderInput: /(^|\/)\.aider\.input\.history$/,
} as const;

type Parse = (file: SessionFile) => readonly AiSession[];

const one = (parse: (file: SessionFile) => AiSession | null): Parse => (file) => {
  const session = parse(file);
  return session === null ? [] : [session];
};

/** The session parsers, run first so the history fallbacks know which sessions have a file. */
const SESSION_PARSERS: readonly (readonly [RegExp, Parse])[] = [
  [SESSION_FILE_PATTERNS.claudeCodeSession, one(parseClaudeCodeSession)],
  [SESSION_FILE_PATTERNS.codexSession, one(parseCodexSession)],
  [SESSION_FILE_PATTERNS.copilotSession, one(parseCopilotSession)],
  [SESSION_FILE_PATTERNS.aiderChat, parseAiderChatHistory],
];

interface Outcome {
  readonly sessions: readonly AiSession[];
  readonly unreadable: readonly string[];
}

function tryParse(outcome: Outcome, file: SessionFile, parse: Parse): Outcome {
  try {
    return { ...outcome, sessions: [...outcome.sessions, ...parse(file)] };
  } catch (error: unknown) {
    return { ...outcome, unreadable: [...outcome.unreadable, `${file.path}: ${errorMessage(error)}`] };
  }
}

const parserFor = (path: string) => SESSION_PARSERS.find(([pattern]) => pattern.test(path))?.[1] ?? null;

/** The fallbacks: typed prompts of sessions whose own file is missing. */
function historyParsers(known: ReadonlySet<string>, hasAiderChat: boolean): readonly (readonly [RegExp, Parse])[] {
  return [
    [SESSION_FILE_PATTERNS.claudeCodeHistory, (file) => parseClaudeCodeHistory(file, known)],
    [SESSION_FILE_PATTERNS.codexHistory, (file) => parseCodexHistory(file, known)],
    [SESSION_FILE_PATTERNS.aiderInput, hasAiderChat ? () => [] : one(parseAiderInputHistory)],
  ];
}

const byStart = (a: AiSession, b: AiSession) => (a.startedAt ?? "").localeCompare(b.startedAt ?? "");

/** Every session in the files, oldest first; files of no known tool (the shell history) are left alone. */
export function parseSessionFiles(files: readonly SessionFile[]): ParsedSessions {
  const first = files.reduce<Outcome>((outcome, file) => {
    const parse = parserFor(file.path);
    return parse === null ? outcome : tryParse(outcome, file, parse);
  }, { sessions: [], unreadable: [] });
  const known = new Set(first.sessions.map((session) => session.sessionId));
  const hasAiderChat = files.some((file) => SESSION_FILE_PATTERNS.aiderChat.test(file.path));
  const fallbacks = historyParsers(known, hasAiderChat);
  const all = files.reduce<Outcome>((outcome, file) => {
    const parse = fallbacks.find(([pattern]) => pattern.test(file.path))?.[1];
    return parse === undefined ? outcome : tryParse(outcome, file, parse);
  }, first);
  return { sessions: [...all.sessions].sort(byStart), unreadable: all.unreadable };
}
