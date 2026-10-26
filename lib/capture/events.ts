/**
 * The streams turned into what Live activity shows: rows for Recent activity (one per commit, prompt,
 * command and AI write; file edits grouped into one row per burst of saves: "Edited <paths>
 * · 34 files") and points for the activity map (every single event, each edit on its own). Pure.
 */
import { AI_TOOL_LABELS, type AiSession } from "../ai-prompts/schema.ts";
import type { SessionCommit } from "../review/commit-log.ts";
import { promptTimelineEvents } from "../review/prompts-count.ts";
import { aiWritesOf } from "./ai-writes.ts";
import type { CaptureEvent, CaptureKind, FileEdit, ShellCommand, Stream } from "./schema.ts";
import { CAPTURE_ROW_TEXT } from "./texts.ts";

/** Saves closer together than this are one "Edited …" row. */
const EDIT_BURST_GAP_MS = 5 * 60_000;

export interface CaptureInputs {
  readonly commits: Stream<SessionCommit>;
  readonly edits: Stream<FileEdit>;
  readonly commands: Stream<ShellCommand>;
  /** The AI tools' sessions (lib/ai-prompts): the prompts and the AI writes. */
  readonly prompts: Stream<AiSession>;
}

/** One thing that happened, for the activity map. */
export interface ActivityPoint {
  readonly kind: CaptureKind;
  readonly at: string;
}

const itemsOf = <T>(stream: Stream<T>): readonly T[] => ("items" in stream ? stream.items : []);

const timeOf = (at: string) => Date.parse(at);
const byTime = (a: { readonly at: string }, b: { readonly at: string }) => timeOf(a.at) - timeOf(b.at);

function commitRows(commits: readonly SessionCommit[]): readonly CaptureEvent[] {
  return commits.flatMap((commit) => (commit.at === null ? [] : [{ key: `commit:${commit.hash}`, kind: "commit", at: commit.at, title: CAPTURE_ROW_TEXT.commit(commit.subject), detail: CAPTURE_ROW_TEXT.commitDetail(commit) }]));
}

function promptRows(sessions: readonly AiSession[]): readonly CaptureEvent[] {
  return promptTimelineEvents({ sessions: [...sessions] }).flatMap((prompt) =>
    prompt.at === null ? [] : [{ key: `prompt:${prompt.number}`, kind: "prompt", at: prompt.at, title: CAPTURE_ROW_TEXT.prompt(prompt.toolLabel, prompt.firstWords), detail: CAPTURE_ROW_TEXT.promptDetail(prompt.chars) }],
  );
}

const commandRows = (commands: readonly ShellCommand[]): readonly CaptureEvent[] =>
  commands.map((command, index) => ({ key: `command:${index}:${command.at}`, kind: "command", at: command.at, title: CAPTURE_ROW_TEXT.command(command.text), detail: null }));

const aiWriteRows = (sessions: readonly AiSession[]): readonly CaptureEvent[] =>
  aiWritesOf(sessions).map((write) => ({ key: `ai:${write.key}`, kind: "ai_write", at: write.at, title: CAPTURE_ROW_TEXT.aiWrite(AI_TOOL_LABELS[write.tool], write.paths), detail: CAPTURE_ROW_TEXT.aiWriteDetail(write.call) }));

/** Saves in time order, split where more than EDIT_BURST_GAP_MS passed. */
export function editBursts(edits: readonly FileEdit[]): readonly (readonly FileEdit[])[] {
  return edits.toSorted(byTime).reduce<readonly (readonly FileEdit[])[]>((bursts, edit) => {
    const last = bursts.at(-1);
    const previous = last?.at(-1);
    if (last === undefined || previous === undefined || timeOf(edit.at) - timeOf(previous.at) > EDIT_BURST_GAP_MS) return [...bursts, [edit]];
    return [...bursts.slice(0, -1), [...last, edit]];
  }, []);
}

/** One row per burst, at its last save, the newest file first. */
function editRows(edits: readonly FileEdit[]): readonly CaptureEvent[] {
  return editBursts(edits).flatMap((burst) => {
    const last = burst.at(-1);
    if (last === undefined) return [];
    const paths = burst.toReversed().map((edit) => edit.path);
    return [{ key: `edit:${last.at}:${burst.length}`, kind: "edit" as const, at: last.at, title: CAPTURE_ROW_TEXT.edit(paths), detail: CAPTURE_ROW_TEXT.editDetail(burst.length) }];
  });
}

/** Every row, newest first. */
export function captureRows(inputs: CaptureInputs): readonly CaptureEvent[] {
  const sessions = itemsOf(inputs.prompts);
  const rows = [...commitRows(itemsOf(inputs.commits)), ...promptRows(sessions), ...commandRows(itemsOf(inputs.commands)), ...editRows(itemsOf(inputs.edits)), ...aiWriteRows(sessions)];
  return rows.toSorted((a, b) => timeOf(b.at) - timeOf(a.at));
}

/** Every single event for the map: each saved file counts once, unlike the grouped rows. */
export function activityPoints(inputs: CaptureInputs): readonly ActivityPoint[] {
  const sessions = itemsOf(inputs.prompts);
  const point = (kind: CaptureKind) => (item: { readonly at: string | null }): readonly ActivityPoint[] => (item.at === null ? [] : [{ kind, at: item.at }]);
  return [
    ...itemsOf(inputs.commits).flatMap(point("commit")),
    ...promptTimelineEvents({ sessions: [...sessions] }).flatMap(point("prompt")),
    ...itemsOf(inputs.commands).flatMap(point("command")),
    ...itemsOf(inputs.edits).flatMap(point("edit")),
    ...aiWritesOf(sessions).flatMap(point("ai_write")),
  ];
}
