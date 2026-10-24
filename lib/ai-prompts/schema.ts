/**
 * The AI conversations a candidate had inside the workspace, read out of the tools' own
 * session files at submit and stored as one record per invite. The contract between the
 * capture (workspace/collect.ts), the review page's AI Prompts tab and the grader.
 */
import { z } from "zod";
import { inviteTokenSchema } from "../invite/schema.ts";

export const AI_TOOLS = ["claude-code", "codex", "copilot", "aider"] as const;
export type AiTool = (typeof AI_TOOLS)[number];
export const AI_TOOL_LABELS: Readonly<Record<AiTool, string>> = {
  "claude-code": "Claude Code",
  codex: "Codex",
  copilot: "Copilot",
  aider: "Aider",
};

export const AI_PROMPTS_RECORD_VERSION = 1;
/** Text kept per message; longer texts are cut with a marker so one record stays small. */
export const MAX_MESSAGE_CHARS = 20_000;

const isoDate = z.iso.datetime();

/** One call the assistant made (a shell command, a file edit, a search), as the tool logged it. */
export const aiToolCallSchema = z.object({
  name: z.string().min(1),
  /** The call's input, as text (a command line, a path plus a summary of the edit). */
  input: z.string().max(MAX_MESSAGE_CHARS),
});
export type AiToolCall = z.infer<typeof aiToolCallSchema>;

export const aiMessageSchema = z.object({
  /** user: the candidate's prompt. assistant: the tool's reply. */
  role: z.enum(["user", "assistant"]),
  /** When the tool logged it; null when the file carries no time. */
  at: isoDate.nullable(),
  text: z.string().max(MAX_MESSAGE_CHARS),
  toolCalls: z.array(aiToolCallSchema),
});
export type AiMessage = z.infer<typeof aiMessageSchema>;

export const aiSessionSchema = z.object({
  tool: z.enum(AI_TOOLS),
  /** The tool's own id for the session, or the file name when it has none. */
  sessionId: z.string().min(1),
  startedAt: isoDate.nullable(),
  /** In the order the tool logged them. */
  messages: z.array(aiMessageSchema),
});
export type AiSession = z.infer<typeof aiSessionSchema>;

/** Every AI conversation of one submission. One per invite; empty sessions when no tool was used. */
export const aiPromptsRecordSchema = z.object({
  version: z.literal(AI_PROMPTS_RECORD_VERSION),
  token: inviteTokenSchema,
  collectedAt: isoDate,
  sessions: z.array(aiSessionSchema),
  /** Session files that could not be read, named so a reviewer knows what is missing. */
  unreadable: z.array(z.string()),
});
export type AiPromptsRecord = z.infer<typeof aiPromptsRecordSchema>;

/** How many prompts the candidate typed, over every tool: the "N prompts" count. */
export function countPrompts(record: Pick<AiPromptsRecord, "sessions">): number {
  return record.sessions.reduce(
    (sum, session) => sum + session.messages.filter((message) => message.role === "user").length,
    0,
  );
}

/** Prompt count per tool, only for tools that were used, in AI_TOOLS order. */
export function promptsPerTool(record: Pick<AiPromptsRecord, "sessions">): ReadonlyArray<{ readonly tool: AiTool; readonly prompts: number }> {
  return AI_TOOLS.map((tool) => ({
    tool,
    prompts: countPrompts({ sessions: record.sessions.filter((session) => session.tool === tool) }),
  })).filter(({ prompts }) => prompts > 0);
}
