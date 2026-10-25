import type { AiPromptsRecord } from "../ai-prompts/schema.ts";
import type { SessionRow } from "../history/timeline-view.ts";
import { promptTimelineEvents } from "./prompts-count.ts";

export const PROMPT_ROW_TEXT = {
  title: (number: number, tool: string) => `AI prompt #${number} · ${tool}`,
  chars: (count: number) => `${count} chars`,
} as const;

export function promptSessionRows(record: Pick<AiPromptsRecord, "sessions"> | null): readonly SessionRow[] {
  if (record === null) return [];
  return promptTimelineEvents(record).flatMap((event) =>
    event.at === null ? [] : [{ key: `prompt:${event.number}`, at: event.at, title: PROMPT_ROW_TEXT.title(event.number, event.toolLabel), detail: event.firstWords, note: PROMPT_ROW_TEXT.chars(event.chars) }],
  );
}
