/** Live activity's aggregation (hour cells, day totals, chip counts, filters, edit rows) and the view it adds up to. */
import { describe, expect, it } from "vitest";
import type { AiSession } from "../lib/ai-prompts/schema.ts";
import { activityDays, dayLabelOf, filterRows, levelOf, ptHourOf, rowCounts, totalOf } from "../lib/capture/aggregate.ts";
import { activityPoints, type CaptureInputs, captureRows, editBursts } from "../lib/capture/events.ts";
import { parseCapture } from "../lib/capture/parse.ts";
import { MAX_LEVEL, MAX_SENT_EVENTS } from "../lib/capture/schema.ts";
import { CAPTURE_MISSING_TEXT } from "../lib/capture/texts.ts";
import { buildCaptureView } from "../lib/capture/view.ts";
import { AT, captureText } from "./capture-fixtures.ts";

const PROMPT_AT = "2026-10-25T22:35:00.000Z";
const SESSIONS: readonly AiSession[] = [
  {
    tool: "codex",
    sessionId: "s1",
    startedAt: PROMPT_AT,
    messages: [
      { role: "user", at: PROMPT_AT, text: "Explain app/core/report.py in three sentences", toolCalls: [] },
      { role: "assistant", at: "2026-10-25T22:36:00.000Z", text: "Finish.", toolCalls: [{ name: "apply_patch", input: "*** Begin Patch\n*** Update File: NOTES.md\n*** End Patch" }] },
    ],
  },
];

function inputs(overrides: Partial<CaptureInputs> = {}): CaptureInputs {
  return { ...parseCapture(captureText()), prompts: { items: SESSIONS }, ...overrides };
}

describe("PT hours and levels", () => {
  it("places an instant in its Pacific day and hour", () => {
    expect(ptHourOf(AT.secondCommit)).toEqual({ day: "2026-10-25", hour: 15 });
    expect(ptHourOf("2026-10-26T06:59:00.000Z")).toEqual({ day: "2026-10-25", hour: 23 });
    expect(ptHourOf("2026-10-26T07:00:00.000Z")).toEqual({ day: "2026-10-26", hour: 0 });
    // After the switch back to PST (Nov 1, 2026) the offset is 8 hours.
    expect(ptHourOf("2026-11-02T08:00:00.000Z")).toEqual({ day: "2026-11-02", hour: 0 });
    expect(dayLabelOf("2026-10-25")).toBe("Sun, Oct 25");
  });

  it("shades an hour relative to the busiest one, empty hours unshaded", () => {
    expect(levelOf(0, 10)).toBe(0);
    expect(levelOf(1, 10)).toBe(1);
    expect(levelOf(5, 10)).toBe(2);
    expect(levelOf(7, 10)).toBe(3);
    expect(levelOf(10, 10)).toBe(MAX_LEVEL);
    expect(levelOf(3, 0)).toBe(0);
  });
});

describe("the activity map", () => {
  it("has a row per day with 24 cells and the day's hours, commits, prompts and edits", () => {
    const days = activityDays(activityPoints(inputs()));
    expect(days).toHaveLength(1);
    const [day] = days;
    expect(day?.label).toBe("Sun, Oct 25");
    expect(day?.counts).toHaveLength(24);
    // 15:xx PT: two commits, three commands, the prompt, the AI write, two saves. 16:30 PT: one save.
    expect(day?.counts[15]).toBe(9);
    expect(day?.counts[16]).toBe(1);
    expect(day?.levels[15]).toBe(MAX_LEVEL);
    expect(day?.levels[16]).toBe(1);
    expect(day?.levels[14]).toBe(0);
    expect({ hours: day?.hours, commits: day?.commits, prompts: day?.prompts, edits: day?.edits }).toEqual({ hours: 2, commits: 2, prompts: 1, edits: 3 });
  });

  it("shows two days oldest first, shaded against the busiest hour of both", () => {
    const late = { items: [{ path: "x.py", at: "2026-10-26T08:00:00.000Z" }] };
    const days = activityDays(activityPoints(inputs({ edits: late })));
    expect(days.map((day) => day.key)).toEqual(["2026-10-25", "2026-10-26"]);
    expect(days[1]?.levels[1]).toBe(1);
  });
});

describe("Recent activity", () => {
  it("groups saves less than five minutes apart into one Edited row at the last save", () => {
    const bursts = editBursts([
      { path: "b.py", at: AT.editB },
      { path: "a.py", at: AT.editA },
      { path: "NOTES.md", at: AT.editNotes },
    ]);
    expect(bursts.map((burst) => burst.map((edit) => edit.path))).toEqual([["a.py", "NOTES.md"], ["b.py"]]);
  });

  it("lists every kind newest first", () => {
    const rows = captureRows(inputs());
    expect(rows.map((row) => [row.kind, row.title, row.detail])).toEqual([
      ["edit", "Edited app/b.py", "1 file"],
      ["edit", "Edited NOTES.md, app/a.py", "2 files"],
      ["commit", 'Committed "second commit"', "a1b2c3d · +4 −1 · 2 files"],
      ["ai_write", "Codex wrote NOTES.md", "apply_patch tool call"],
      ["prompt", "Prompted Codex: Explain app/core/report.py in three sentences", "45 chars"],
      ["command", "Ran for f in a b; do echo $f done", null],
      ["command", "Ran export OPENAI_API_KEY=•••", null],
      ["command", "Ran git status --short", null],
      ["commit", 'Committed "first commit"', "9f8e7d6 · +2 −0 · 1 file"],
    ]);
  });

  it("counts rows per chip and filters by kind", () => {
    const rows = captureRows(inputs());
    const counts = rowCounts(rows);
    expect(counts).toEqual({ prompt: 1, commit: 2, command: 3, edit: 2, ai_write: 1 });
    expect(totalOf(counts)).toBe(9);
    expect(filterRows(rows, "all")).toHaveLength(9);
    expect(filterRows(rows, "command").every((row) => row.kind === "command")).toBe(true);
    expect(filterRows(rows, "prompt")).toHaveLength(1);
  });
});

describe("buildCaptureView", () => {
  it("says which streams are missing and why", () => {
    const view = buildCaptureView(inputs({ commands: { missing: CAPTURE_MISSING_TEXT.commandsOff }, prompts: { missing: CAPTURE_MISSING_TEXT.promptsUnreadable } }), "live", new Date(AT.editB));
    expect(view.missing).toEqual([
      { stream: "prompts", reason: CAPTURE_MISSING_TEXT.promptsUnreadable },
      { stream: "commands", reason: CAPTURE_MISSING_TEXT.commandsOff },
    ]);
    expect(view.counts.command).toBe(0);
    expect(view.source).toBe("live");
    expect(view.readAt).toBe(AT.editB);
  });

  it("sends at most MAX_SENT_EVENTS rows but counts them all", () => {
    const many = { items: Array.from({ length: MAX_SENT_EVENTS + 5 }, (_, index) => ({ at: new Date(Date.parse(AT.status) + index * 1_000).toISOString(), text: `echo ${index}` })) };
    const view = buildCaptureView(inputs({ commands: many }), "live", new Date(AT.editB));
    expect(view.events).toHaveLength(MAX_SENT_EVENTS);
    expect(view.counts.command).toBe(MAX_SENT_EVENTS + 5);
  });
});
