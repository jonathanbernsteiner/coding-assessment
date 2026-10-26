/**
 * The candidate's AI prompts as rows of the Timeline's SESSION group ("AI Prompt #n ·
 * tool · first words · N chars"), from promptTimelineEvents. Prompts the tool logged without a
 * time are left out of the timeline (they stay on the AI chats tab). Pure.
 */
import type { AiPromptsRecord } from "../ai-prompts/schema.ts";
import type { SessionRow } from "../history/timeline-view.ts";
import { promptTimelineEvents } from "./prompts-count.ts";

const PROMPT_ROW_TEXT = {
  title: (number: number, tool: string) => `AI prompt #${number} · ${tool}`,
  chars: (count: number) => `${count} chars`,
} as const;

export function promptSessionRows(record: Pick<AiPromptsRecord, "sessions"> | null): readonly SessionRow[] {
  if (record === null) return [];
  return promptTimelineEvents(record).flatMap((event) =>
    event.at === null ? [] : [{ key: `prompt:${event.number}`, at: event.at, title: PROMPT_ROW_TEXT.title(event.number, event.toolLabel), detail: event.firstWords, note: PROMPT_ROW_TEXT.chars(event.chars) }],
  );
}
