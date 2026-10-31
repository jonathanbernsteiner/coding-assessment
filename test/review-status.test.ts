/** What reviewers read about a transcription run and an answer without video: plain words, no commands. */
import { afterEach, describe, expect, it } from "vitest";
import { NO_VIDEO_NOTE, transcriptNote } from "../components/review/answer-text.ts";
import { hasStatus } from "../lib/invite/schema.ts";
import { TRANSCRIPTION_NOTICE_TEXT, transcriptionNotice, transcriptionNoticeView } from "../lib/review/transcription-notice.ts";
import { MAX_AUTO_ATTEMPTS, TRANSCRIPTION_STALE_MS, transcribeWalkthrough } from "../lib/services/transcription.ts";
import type { TranscriptRecord } from "../lib/transcription/record.ts";
import { NO_CLIPS, type QuestionTranscript } from "../lib/transcription/types.ts";
import { createTestContext, type TestContext } from "./helpers.ts";
import { submittedInvite, transcriptionDeps } from "./transcription-helpers.ts";

let ctx: TestContext;
afterEach(() => ctx?.cleanup());

async function recordedInvite() {
  ctx = await createTestContext();
  const token = await submittedInvite(ctx);
  const { record } = await transcribeWalkthrough(transcriptionDeps(ctx), token, "auto");
  const invite = await ctx.deps.invites.findByToken(token);
  if (invite === null || !hasStatus(invite, "submitted")) throw new Error("not submitted");
  return { invite, record };
}

const failedAnswer: QuestionTranscript = {
  question: 3,
  status: "failed",
  take: 1,
  startMs: 40_000,
  endMs: null,
  endReason: "interrupted",
  durationSeconds: null,
  clips: NO_CLIPS,
  text: "",
  segments: [],
  error: "Could not read the length of /tmp/work/q3-screen.mp4",
};

describe("transcription notice on the review page", () => {
  it("says nothing once the transcripts are ready, and that it is working while a run holds the record", async () => {
    const { invite, record } = await recordedInvite();
    // The record started on the test clock, so "now" sits there too (a run older than the stale limit counts as stalled).
    const now = new Date(Date.parse(record.startedAt) + 1_000);
    expect(transcriptionNotice(invite, record, now)).toBeNull();
    expect(transcriptionNotice(invite, null, now)).toBeNull();
    expect(transcriptionNotice(invite, { ...record, status: "transcribing" }, now)).toBe("transcribing");
    // A run that never finished (the job never ran, or was cut off) is stalled after the stale limit: Retry, with since when.
    const stale = new Date(now.getTime() + TRANSCRIPTION_STALE_MS);
    expect(transcriptionNotice(invite, { ...record, status: "transcribing" }, stale)).toBe("stalled");
    expect(transcriptionNoticeView(invite, { ...record, status: "transcribing" }, stale)).toMatchObject({ kind: "stalled", canRetry: true, reason: null, since: expect.stringMatching(/\d{4} at \d{1,2}:\d\d [AP]M/) });
    expect(transcriptionNoticeView(invite, { ...record, status: "transcribing" }, now)?.canRetry).toBe(false);
  });

  it("says a failed run is retried automatically while the cron still will, and offers only Retry after that", async () => {
    const { invite, record } = await recordedInvite();
    const failed: TranscriptRecord = { ...record, status: "failed", error: "ffmpeg failed: moov atom not found", attempt: 1 };
    const now = new Date();
    expect(transcriptionNotice(invite, failed, now)).toBe("retrying");
    expect(transcriptionNotice(invite, { ...failed, attempt: MAX_AUTO_ATTEMPTS }, now)).toBe("failed");
    expect(transcriptionNoticeView(invite, failed, now)).toMatchObject({ kind: "retrying", reason: "ffmpeg failed: moov atom not found", canRetry: true });
  });

  it("never tells reviewers to run a command", () => {
    for (const text of Object.values(TRANSCRIPTION_NOTICE_TEXT)) expect(text).not.toMatch(/pnpm|token|server log/i);
    expect(TRANSCRIPTION_NOTICE_TEXT.retrying).toBe("Transcription failed, retrying automatically. This page updates by itself.");
  });
});

describe("an answer without video", () => {
  it("reads No video for this part instead of the cutting error", async () => {
    const { record } = await recordedInvite();
    expect(transcriptNote(failedAnswer, record)).toBe(NO_VIDEO_NOTE);
    expect(NO_VIDEO_NOTE).toBe("No video for this part.");
  });
});
