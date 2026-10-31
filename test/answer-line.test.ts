/**
 * The "A:" line shows the candidate's own words and nothing else, and "No answer recorded." when an
 * answer holds no usable speech.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { AnswerLine } from "../components/review/answer-line.tsx";
import { transcriptNote } from "../components/review/answer-text.ts";
import { VIDEO_TEXT } from "../components/review/texts.ts";
import { VideoTab } from "../components/review/video-tab.tsx";
import { ANSWER_PREVIEW_CHARS, answerWords } from "../lib/review/answer-words.ts";
import { buildPlaylist, everyQuestion, type Playlist } from "../lib/review/playlist.ts";
import { transcribeWalkthrough } from "../lib/services/transcription.ts";
import { type TranscriptRecord, transcriptRecordSchema } from "../lib/transcription/record.ts";
import type { Transcriber } from "../lib/transcription/transcriber.ts";
import { QUESTIONS } from "./challenge.ts";
import { createTestContext, type TestContext } from "./helpers.ts";
import { submittedInvite, transcriptionDeps } from "./transcription-helpers.ts";

const TOKEN = "e".repeat(64);
const REVIEW_ID = "1".repeat(24);
const LONG =
  "I would keep both search forms for now. They round scores differently, and nobody has checked which result people rely on, " +
  "so my first step would be a test that runs the same queries through each and prints where they disagree. After a few weeks without differences I would delete the older one and its settings.";
/** Invented summaries, as an older record version stored them. */
const STORED_SUMMARIES = [
  "The candidate considered whether the sample works.",
  "The candidate mentioned that they would leave the audit log out.",
  "The candidate explains a plan.",
  "A summary of the long answer.",
];
/** What the page may say instead of words: never a sentence about the answer. */
const NOTES: ReadonlySet<string> = new Set([VIDEO_TEXT.noAnswer, VIDEO_TEXT.neverReached, VIDEO_TEXT.noVideo, VIDEO_TEXT.transcribing, VIDEO_TEXT.transcriptionFailed]);

/** One answer as an older record stores it, with its AI summary. */
function storedAnswer(question: number, status: string, text: string, summary: string | null): Record<string, unknown> {
  const hasVideo = status !== "not_answered";
  return {
    question,
    status,
    take: hasVideo ? 1 : null,
    startMs: hasVideo ? question * 10_000 : null,
    endMs: hasVideo ? question * 10_000 + 9_000 : null,
    endReason: hasVideo ? "next" : null,
    durationSeconds: hasVideo ? 9 : null,
    clips: { screen: hasVideo ? { key: `${TOKEN}/q${question}-screen.mp4`, bytes: 10 } : null, camera: null, audio: null },
    text,
    segments: text.trim() === "" ? [] : [{ startSeconds: 1, endSeconds: 2.4, text }],
    error: null,
    summary,
  };
}

/** An older record's shape, plus the cases around it: silent with stale text, blank, long, never reached. */
const STORED_RECORD = {
  token: TOKEN,
  walkthroughVersion: "0123456789abcdef",
  runId: "00000000-0000-4000-8000-0000000000aa",
  attempt: 1,
  status: "ready",
  startedAt: "2026-10-31T22:41:48.145Z",
  finishedAt: "2026-10-31T22:42:21.083Z",
  error: null,
  model: "whisper-1",
  questions: [
    storedAnswer(1, "silent", "", null),
    storedAnswer(2, "transcribed", "First I checked that the program runs.", STORED_SUMMARIES[0] ?? null),
    storedAnswer(3, "transcribed", "Then I read the tests.", STORED_SUMMARIES[1] ?? null),
    storedAnswer(4, "silent", "Thank you.", STORED_SUMMARIES[2] ?? null),
    storedAnswer(5, "transcribed", "   ", STORED_SUMMARIES[2] ?? null),
    storedAnswer(6, "transcribed", LONG, STORED_SUMMARIES[3] ?? null),
    storedAnswer(7, "not_answered", "", null),
  ],
};

const decoded = (html: string) => html.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
/** What a reviewer reads on the A: line, without the Show all / Show less button. */
const shownWords = (html: string) => decoded(html.replace(/<button[^>]*>.*?<\/button>/g, "").replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();

function playlistOf(record: TranscriptRecord): Playlist {
  return buildPlaylist({ reviewId: REVIEW_ID, answers: everyQuestion(record.questions, QUESTIONS.length), questions: QUESTIONS, noteOf: (answer) => transcriptNote(answer, record) });
}

/** The A: line of every question, as rendered. */
function answerLines(record: TranscriptRecord): readonly string[] {
  return playlistOf(record).clips.map((clip) => shownWords(renderToStaticMarkup(createElement(AnswerLine, { clip }))));
}

let ctx: TestContext | undefined;
afterEach(() => ctx?.cleanup());

describe("the A: line", () => {
  const record = transcriptRecordSchema.parse(STORED_RECORD);

  it("drops the AI summaries of older records when they are read", () => {
    expect(record.questions.map((answer) => Object.hasOwn(answer, "summary"))).toEqual(record.questions.map(() => false));
  });

  it("shows only words from the answer's own transcript, or a fixed note, for every answer", () => {
    const lines = answerLines(record);
    lines.forEach((line, index) => {
      if (NOTES.has(line)) return;
      const transcript = record.questions[index]?.text.trim() ?? "";
      const words = line.endsWith(VIDEO_TEXT.shortened) ? line.slice(0, -VIDEO_TEXT.shortened.length) : line;
      expect(words, `question ${index + 1}`).not.toBe("");
      expect(transcript.startsWith(words), `question ${index + 1} shows "${line}"`).toBe(true);
    });
    for (const summary of STORED_SUMMARIES) expect(lines.join("\n")).not.toContain(summary);
    expect(lines.join("\n")).not.toMatch(/audit log|candidate mentioned|circular/i);
  });

  it("reads every answer as spoken, and No answer recorded where nothing usable was said", () => {
    const words = answerWords(LONG);
    expect(answerLines(record)).toEqual([
      VIDEO_TEXT.noAnswer,
      "First I checked that the program runs.",
      "Then I read the tests.",
      VIDEO_TEXT.noAnswer,
      VIDEO_TEXT.noAnswer,
      `${words.preview}${VIDEO_TEXT.shortened}`,
      VIDEO_TEXT.noVideo,
    ]);
    expect(VIDEO_TEXT.noAnswer).toBe("No answer recorded.");
  });

  it("cuts a long answer where a word ends, with the whole transcript one click away", () => {
    const words = answerWords(LONG);
    expect(words).toMatchObject({ full: LONG, isShortened: true });
    expect(LONG.startsWith(words.preview)).toBe(true);
    expect(words.preview.length).toBeLessThanOrEqual(ANSWER_PREVIEW_CHARS);
    expect(LONG.charAt(words.preview.length)).toBe(" ");
    const html = renderToStaticMarkup(createElement(AnswerLine, { clip: { hasVideo: true, note: null, answer: LONG } }));
    expect(html).toContain(`aria-expanded="false"`);
    expect(decoded(html)).toContain(`>${VIDEO_TEXT.showAll}</button>`);
    expect(answerWords(" Short answer. ")).toEqual({ full: "Short answer.", preview: "Short answer.", isShortened: false });
    expect(renderToStaticMarkup(createElement(AnswerLine, { clip: { hasVideo: true, note: null, answer: "Short answer." } }))).not.toContain("<button");
  });

  it("never puts a summary anywhere on the Video walkthrough tab, and keeps the transcript column's real lines", () => {
    const html = decoded(renderToStaticMarkup(createElement(VideoTab, { reviewId: REVIEW_ID, record, walkthroughDone: true, questions: QUESTIONS, answered: 6 })));
    for (const summary of STORED_SUMMARIES) expect(html).not.toContain(summary);
    expect(html).toContain("Then I read the tests.");
    expect(html).toContain(VIDEO_TEXT.noAnswer);
  });
});

describe("an answer without usable speech", () => {
  /** Hears `heard[n - 1]` in question n's audio; the fake cutter has no audio for question 2 (no speech by its level). */
  function transcriberHearing(heard: readonly string[]): Transcriber {
    return {
      modelId: "fake-transcriber",
      async transcribe(_audio, fileName, durationSeconds) {
        const text = heard[Number(/^q(\d+)/.exec(fileName)?.[1]) - 1] ?? "";
        return { text, segments: text === "" ? [] : [{ startSeconds: 0, endSeconds: durationSeconds, text }] };
      },
    };
  }

  it("reads No answer recorded after a run: no speech by level, an empty transcript, or Whisper's silence phrase", async () => {
    ctx = await createTestContext();
    const token = await submittedInvite(ctx);
    const heard = ["", "", "Thank you for watching!", "We would add an audit log per order.", "", "", ""];
    const { record } = await transcribeWalkthrough(transcriptionDeps(ctx, { transcriber: transcriberHearing(heard) }), token, "auto");
    expect(record.questions.map((answer) => answer.status)).toEqual(["silent", "silent", "silent", "transcribed"]);
    // The fake cutter stores audio only, so the card would say "No video"; what it carries for the A: line is checked here.
    const said = playlistOf(record).clips.map((clip) => clip.note ?? clip.answer);
    expect(said.slice(0, 4)).toEqual([VIDEO_TEXT.noAnswer, VIDEO_TEXT.noAnswer, VIDEO_TEXT.noAnswer, "We would add an audit log per order."]);
  });
});
