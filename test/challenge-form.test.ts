/** the zip peek behind the suggested title, the per-row form errors, the hour split and the stalled image's Retry. */
import { describe, expect, it } from "vitest";
import { fieldErrorsOf, LIMITS, splitMinutes, toMinutes } from "../components/admin/challenges/configuration-draft.ts";
import { SNAPSHOT_DETAILS, snapshotChipOf, STALLED_AFTER_MS } from "../lib/challenges/snapshot-view.ts";
import { suggestedTitle, topFolderOf } from "../lib/challenges/zip-peek.ts";
import { START } from "./helpers.ts";
import { starterZip, storedZip } from "./zip-helpers.ts";

const asArrayBuffer = (buffer: Buffer): ArrayBuffer => buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer;
const FORM = { timeLimitMinutes: 30, deadlineDays: 7, readSeconds: 20, desktopEditors: true, questions: [{ text: "Why?", answerSeconds: 60 }] };

describe("challenge form fixes", () => {
  it("peeks the top folder of a zip in the browser and suggests the title from it", () => {
    expect(topFolderOf(asArrayBuffer(starterZip("my-take_home")))).toBe("my-take_home");
    expect(topFolderOf(asArrayBuffer(starterZip("")))).toBeNull();
    expect(topFolderOf(asArrayBuffer(storedZip([{ name: "a/x.txt", content: "x" }, { name: "b/y.txt", content: "y" }])))).toBeNull();
    expect(topFolderOf(asArrayBuffer(Buffer.from("not a zip")))).toBeNull();
    expect(suggestedTitle("my-take_home", "x.zip")).toBe("My take home");
    expect(suggestedTitle(null, "Starter Kit.zip")).toBe("Starter Kit");
    expect(suggestedTitle(null, "---.zip")).toBe("");
  });

  it("names every wrong row of the configuration form", () => {
    expect(fieldErrorsOf(FORM, true)).toEqual({});
    const wrong = fieldErrorsOf({ timeLimitMinutes: 300, deadlineDays: 0, readSeconds: 1, desktopEditors: true, questions: [{ text: "", answerSeconds: 60 }, { text: "ok", answerSeconds: 5 }] }, false);
    expect(wrong).toEqual({
      timeLimitMinutes: "Time limit is 1 minute to 4 h 55 min.",
      deadlineDays: "Submission deadline is 1 to 60 days after the invite.",
      readSeconds: "Reading time is 5 to 60 seconds.",
      "questions.0": "Every question needs its text.",
      "questions.1": "Answer time is 30 to 600 seconds.",
    });
    expect(fieldErrorsOf({ ...FORM, questions: [] }, false)).toEqual({});
    expect(LIMITS.maxHours).toBe(4);
    expect(splitMinutes(125)).toEqual({ hours: 2, minutes: 5 });
    expect(toMinutes(4, 55)).toBe(295);
  });

  it("offers Retry on an image queued or building for longer than a build can take", () => {
    const later = new Date(START.getTime() + STALLED_AFTER_MS);
    expect(snapshotChipOf({ snapshotState: "pending", snapshotError: null, snapshotAt: START.toISOString() }, later)).toMatchObject({ canRetry: true, isInProgress: true, detail: SNAPSHOT_DETAILS.stalled(20) });
    expect(snapshotChipOf({ snapshotState: "pending", snapshotError: null, snapshotAt: START.toISOString() }, START)).toMatchObject({ canRetry: false, detail: SNAPSHOT_DETAILS.queued });
    expect(snapshotChipOf({ snapshotState: "building", snapshotError: null, snapshotAt: null }, later)).toMatchObject({ canRetry: false });
  });
});

describe("time limits over an hour", async () => {
  const { formatTimeLimit } = await import("../lib/invite/timer.ts");
  it("read as hours and minutes", () => {
    expect(formatTimeLimit(30 * 60_000)).toBe("30 min");
    expect(formatTimeLimit(90 * 60_000)).toBe("1 h 30 min");
    expect(formatTimeLimit(120 * 60_000)).toBe("2 h");
    expect(formatTimeLimit(295 * 60_000)).toBe("4 h 55 min");
    expect(formatTimeLimit(90 * 1_000)).toBe("90 sec");
  });
});
