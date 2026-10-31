/** The walkthrough as one timeline: clip offsets, seeking, skipping answers without video, the transcript lines. */
import { describe, expect, it } from "vitest";
import { activeLineKey, buildPlaylist, clipSrc, locate, nextPlayable, overallSeconds, playableIndexes, transcriptLines } from "../lib/review/playlist.ts";
import { NO_CLIPS, type QuestionTranscript } from "../lib/transcription/types.ts";

const REVIEW_ID = "0".repeat(24);
const TOKEN = "a".repeat(64);
const QUESTIONS = [
  { text: "Why?", answerSeconds: 120 },
  { text: "How?", answerSeconds: 60 },
  { text: "When?", answerSeconds: 240 },
];

function answer(question: number, duration: number | null, segments: readonly { startSeconds: number; text: string }[] = []): QuestionTranscript {
  const hasVideo = duration !== null;
  return {
    question,
    status: hasVideo ? "transcribed" : "failed",
    take: 1,
    startMs: 0,
    endMs: null,
    endReason: "next",
    durationSeconds: duration,
    clips: hasVideo ? { screen: { key: `${TOKEN}/q${question}-screen.mp4`, bytes: 10 }, camera: { key: `${TOKEN}/q${question}-camera.mp4`, bytes: 5 }, audio: null } : NO_CLIPS,
    text: segments.map((segment) => segment.text).join(" "),
    segments: segments.map((segment) => ({ ...segment, endSeconds: segment.startSeconds + 1 })),
    error: null,
  };
}

const answers = [answer(1, 100, [{ startSeconds: 0, text: "Two indexes." }, { startSeconds: 40, text: "They drift apart." }]), answer(2, null), answer(3, 50, [{ startSeconds: 5, text: "Soon." }])];
const playlist = buildPlaylist({ reviewId: REVIEW_ID, answers, questions: QUESTIONS, noteOf: (one) => (one.status === "failed" ? "No video for this part." : null) });

describe("the walkthrough playlist", () => {
  it("lays the clips with video back to back and gives the others no time", () => {
    expect(playlist.clips.map((clip) => [clip.question, clip.startSeconds, clip.durationSeconds, clip.hasVideo])).toEqual([
      [1, 0, 100, true],
      [2, 100, 0, false],
      [3, 100, 50, true],
    ]);
    expect(playlist.totalSeconds).toBe(150);
    expect(playableIndexes(playlist)).toEqual([0, 2]);
    expect(playlist.clips[0]?.screenSrc).toBe(`/r/${REVIEW_ID}/media/q1-screen.mp4?v=10`);
    expect(clipSrc(REVIEW_ID, null)).toBeNull();
  });

  it("finds the clip and offset of a moment, skipping answers without video, and goes back the other way", () => {
    expect(locate(playlist, 0)).toEqual({ clipIndex: 0, offsetSeconds: 0 });
    expect(locate(playlist, 40)).toEqual({ clipIndex: 0, offsetSeconds: 40 });
    expect(locate(playlist, 100)).toEqual({ clipIndex: 2, offsetSeconds: 0 });
    expect(locate(playlist, 130)).toEqual({ clipIndex: 2, offsetSeconds: 30 });
    expect(locate(playlist, 999)).toEqual({ clipIndex: 2, offsetSeconds: 50 });
    expect(locate(playlist, -5)).toEqual({ clipIndex: 0, offsetSeconds: 0 });
    expect(overallSeconds(playlist, 2, 30)).toBe(130);
    expect(nextPlayable(playlist, 0)).toBe(2);
    expect(nextPlayable(playlist, 2)).toBeNull();
    expect(locate(buildPlaylist({ reviewId: REVIEW_ID, answers: [answer(1, null)], questions: QUESTIONS, noteOf: () => null }), 0)).toBeNull();
  });

  it("lists a heading per question and times every line on the whole walkthrough", () => {
    const lines = transcriptLines(playlist);
    expect(lines.map((line) => [line.text, line.atSeconds])).toEqual([
      ["Q1. Why?", null],
      ["Two indexes.", 0],
      ["They drift apart.", 40],
      ["Q2. How?", null],
      ["Q3. When?", null],
      ["Soon.", 105],
    ]);
    expect(activeLineKey(lines, { clipIndex: 0, offsetSeconds: 41 }, 41)).toBe("q1-1");
    expect(activeLineKey(lines, { clipIndex: 2, offsetSeconds: 2 }, 102)).toBeNull();
    expect(activeLineKey(lines, null, 0)).toBeNull();
  });

  it("carries each transcribed answer's whole transcript as its words, nothing for the others, and the note for an answer without video", () => {
    expect(playlist.clips.map((clip) => clip.answer)).toEqual(["Two indexes. They drift apart.", "", "Soon."]);
    expect(playlist.clips[1]?.note).toBe("No video for this part.");
  });
});
