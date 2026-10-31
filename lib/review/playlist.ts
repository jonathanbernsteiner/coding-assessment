/**
 * The walkthrough as one timeline: the per-question screen clips played back to back, so the
 * review page has one player, one clock and one scrollable transcript. Pure.
 */
import type { ChallengeQuestion } from "../challenges/schema.ts";
import type { MediaRef } from "../storage/media-store.ts";
import { spokenText } from "./answer-words.ts";
import type { QuestionTranscript, TranscriptSegment } from "../transcription/types.ts";

export interface PlaylistClip {
  /** 1-based question number. */
  readonly question: number;
  readonly questionText: string;
  readonly screenSrc: string | null;
  readonly cameraSrc: string | null;
  /** Where the clip starts in the whole walkthrough, seconds. */
  readonly startSeconds: number;
  /** The clip's length, 0 when there is no video. */
  readonly durationSeconds: number;
  readonly hasVideo: boolean;
  /** The candidate's words: the transcript of a transcribed answer, verbatim; "" otherwise. */
  readonly answer: string;
  readonly segments: readonly TranscriptSegment[];
  /** What the page says when the answer has no transcript (null when it has one). */
  readonly note: string | null;
}

export interface Playlist {
  readonly clips: readonly PlaylistClip[];
  /** The sum of the clips' lengths, seconds. */
  readonly totalSeconds: number;
}

export interface TranscriptLine {
  readonly key: string;
  readonly clipIndex: number;
  /** Seconds into the whole walkthrough; null for a question heading. */
  readonly atSeconds: number | null;
  readonly text: string;
  readonly isHeading: boolean;
}

/** Where a moment of the whole walkthrough falls: which clip, and how far into it. */
export interface ClipPosition {
  readonly clipIndex: number;
  readonly offsetSeconds: number;
}

export interface PlaylistSource {
  readonly reviewId: string;
  readonly answers: readonly QuestionTranscript[];
  readonly questions: readonly ChallengeQuestion[];
  readonly noteOf: (answer: QuestionTranscript) => string | null;
}

/** The clip's URL; the size in the query keeps a browser from playing a cached clip after a redo. */
export function clipSrc(reviewId: string, clip: MediaRef | null): string | null {
  return clip === null ? null : `/r/${reviewId}/media/${clip.key.split("/").at(-1)}?v=${clip.bytes}`;
}

/** A question the record has no answer for: the candidate never reached it. */
function notReached(question: number): QuestionTranscript {
  return { question, status: "not_answered", take: null, startMs: null, endMs: null, endReason: null, durationSeconds: null, clips: { screen: null, camera: null, audio: null }, text: "", segments: [], error: null };
}

/**
 * Every question of the assessment in order: the
 * record's answers, and a "never reached" one for each question it does not hold.
 */
export function everyQuestion(answers: readonly QuestionTranscript[], total: number): readonly QuestionTranscript[] {
  const byQuestion = new Map(answers.map((answer) => [answer.question, answer]));
  const count = Math.max(total, ...answers.map((answer) => answer.question));
  return Array.from({ length: count }, (_, index) => byQuestion.get(index + 1) ?? notReached(index + 1));
}

/** One clip per answer in question order; answers without a screen clip take no time on the timeline. */
export function buildPlaylist({ reviewId, answers, questions, noteOf }: PlaylistSource): Playlist {
  const clips = answers.reduce<readonly PlaylistClip[]>((done, answer) => {
    const hasVideo = answer.clips.screen !== null;
    const duration = hasVideo ? (answer.durationSeconds ?? 0) : 0;
    const startSeconds = done.reduce((total, clip) => total + clip.durationSeconds, 0);
    const clip: PlaylistClip = {
      question: answer.question,
      questionText: questions[answer.question - 1]?.text ?? "",
      screenSrc: clipSrc(reviewId, answer.clips.screen),
      cameraSrc: clipSrc(reviewId, answer.clips.camera),
      startSeconds,
      durationSeconds: duration,
      hasVideo,
      answer: spokenText(answer),
      segments: answer.segments,
      note: noteOf(answer),
    };
    return [...done, clip];
  }, []);
  return { clips, totalSeconds: clips.reduce((total, clip) => total + clip.durationSeconds, 0) };
}

/** The clips that have video, in order: what the player steps through. */
export const playableIndexes = (playlist: Playlist): readonly number[] => playlist.clips.flatMap((clip, index) => (clip.hasVideo ? [index] : []));

/** The clip playing at `seconds` of the whole walkthrough (the last one that started by then, with video), and the offset into it. */
export function locate(playlist: Playlist, seconds: number): ClipPosition | null {
  const playable = playableIndexes(playlist);
  if (playable.length === 0) return null;
  const at = Math.max(0, seconds);
  const index = playable.findLast((candidate) => (playlist.clips[candidate]?.startSeconds ?? 0) <= at) ?? playable[0] ?? 0;
  const clip = playlist.clips[index];
  if (clip === undefined) return null;
  return { clipIndex: index, offsetSeconds: Math.min(Math.max(0, at - clip.startSeconds), clip.durationSeconds) };
}

/** The playable clip after `clipIndex`; null after the last one. */
export function nextPlayable(playlist: Playlist, clipIndex: number): number | null {
  return playableIndexes(playlist).find((index) => index > clipIndex) ?? null;
}

/** Seconds into the whole walkthrough for `offsetSeconds` into a clip. */
export function overallSeconds(playlist: Playlist, clipIndex: number, offsetSeconds: number): number {
  return (playlist.clips[clipIndex]?.startSeconds ?? 0) + Math.max(0, offsetSeconds);
}

/** Every question's heading and its lines, timed on the whole walkthrough. */
export function transcriptLines(playlist: Playlist): readonly TranscriptLine[] {
  return playlist.clips.flatMap((clip, clipIndex) => [
    { key: `q${clip.question}`, clipIndex, atSeconds: null, text: `Q${clip.question}. ${clip.questionText}`, isHeading: true },
    ...clip.segments.map((segment, index) => ({
      key: `q${clip.question}-${index}`,
      clipIndex,
      atSeconds: clip.startSeconds + segment.startSeconds,
      text: segment.text,
      isHeading: false,
    })),
  ]);
}

/** The line being spoken at `seconds`: the last line of the playing clip that started by then. */
export function activeLineKey(lines: readonly TranscriptLine[], position: ClipPosition | null, seconds: number): string | null {
  if (position === null) return null;
  const spoken = lines.filter((line) => line.clipIndex === position.clipIndex && line.atSeconds !== null && line.atSeconds <= seconds + Number.EPSILON);
  return spoken.at(-1)?.key ?? null;
}
