import { describe, expect, it } from "vitest";
import { joinAtSentenceEnds, sentenceSegments, type TimedWord } from "../lib/transcription/sentences.ts";

const words = (entries: readonly [string, number][]): TimedWord[] =>
  entries.map(([word, start], index) => ({ word, start, end: entries[index + 1]?.[1] ?? start + 0.4 }));

describe("sentence segments", () => {
  it("splits a long segment at sentence ends, timed by the first word of each sentence", () => {
    const segment = { startSeconds: 1.5, endSeconds: 9, text: "Retries cause duplicates. Use an Audit-Log! Then delete web.py." };
    const timed = words([
      ["Retries", 1.5], ["cause", 2], ["duplicates", 2.4], ["Use", 4.1], ["an", 4.4], ["Audit", 4.6], ["Log", 5.3],
      ["Then", 6.8], ["delete", 7.1], ["http", 7.5], ["py", 7.9],
    ]);
    expect(sentenceSegments([segment], timed)).toEqual([
      { text: "Retries cause duplicates.", startSeconds: 1.5, endSeconds: 4.1 },
      { text: "Use an Audit-Log!", startSeconds: 4.1, endSeconds: 6.8 },
      { text: "Then delete web.py.", startSeconds: 6.8, endSeconds: 9 },
    ]);
  });

  it("leaves one-sentence segments and segments without words as they are", () => {
    const one = { startSeconds: 0, endSeconds: 3, text: "Just one sentence." };
    const two = { startSeconds: 3, endSeconds: 6, text: "First. Second." };
    expect(sentenceSegments([one, two], words([["Just", 0.2], ["one", 0.5], ["sentence", 0.9]]))).toEqual([one, two]);
  });

  it("only uses the words inside each segment and never goes back in time", () => {
    const first = { startSeconds: 0, endSeconds: 4, text: "A b. C d." };
    const second = { startSeconds: 4, endSeconds: 8, text: "E f. G h." };
    const timed = words([["A", 0.1], ["b", 0.5], ["C", 2], ["d", 2.5], ["E", 4.2], ["f", 4.6], ["G", 6], ["h", 6.4]]);
    const split = sentenceSegments([first, second], timed);
    expect(split.map((segment) => segment.startSeconds)).toEqual([0, 2, 4, 6]);
    expect(split.every((segment) => segment.endSeconds >= segment.startSeconds)).toBe(true);
  });

  it("joins segments that stop mid sentence, so every line ends where a sentence does", () => {
    // As whisper-1 cut the dry run's first answer: by time, not by sentence.
    const segments = [
      { startSeconds: 0, endSeconds: 4.2, text: "There's one process-wide database session that the weekly" },
      { startSeconds: 4.2, endSeconds: 6, text: "run, and the scripts share." },
      { startSeconds: 6, endSeconds: 8.5, text: "And sending an order isn't a call anyone" },
      { startSeconds: 8.5, endSeconds: 9.4, text: "makes on purpose." },
    ];
    expect(joinAtSentenceEnds(segments)).toEqual([
      { startSeconds: 0, endSeconds: 6, text: "There's one process-wide database session that the weekly run, and the scripts share." },
      { startSeconds: 6, endSeconds: 9.4, text: "And sending an order isn't a call anyone makes on purpose." },
    ]);
  });

  it("keeps lines that already end a sentence, a closing quote included, and an unfinished last line", () => {
    const done = [
      { startSeconds: 0, endSeconds: 2, text: 'He said "ship it."' },
      { startSeconds: 2, endSeconds: 3, text: "Why?" },
      { startSeconds: 3, endSeconds: 4, text: "Because the" },
    ];
    expect(joinAtSentenceEnds(done)).toEqual(done);
    expect(joinAtSentenceEnds(joinAtSentenceEnds(done))).toEqual(done);
  });

  it("splits joined segments again at the sentence ends inside them, timed by their words", () => {
    const segments = [
      { startSeconds: 0, endSeconds: 3, text: "Fix the save hook. Then the" },
      { startSeconds: 3, endSeconds: 5, text: "indexes." },
    ];
    const timed = words([["Fix", 0.1], ["the", 0.4], ["save", 0.7], ["hook", 1], ["Then", 2.2], ["the", 2.6], ["indexes", 3.3]]);
    expect(sentenceSegments(segments, timed)).toEqual([
      { text: "Fix the save hook.", startSeconds: 0, endSeconds: 2.2 },
      { text: "Then the indexes.", startSeconds: 2.2, endSeconds: 5 },
    ]);
  });
});
