/**
 * The numbers of the review's summary card: walkthrough answers accounted for, the
 * candidate's commits read off the stored `git log --oneline`, and the files that differ from the
 * starter. Pure.
 */
import { hasStatus, type Invite } from "../invite/schema.ts";
import type { SubmittedFile } from "../submission/files.ts";
import { STARTER_COMMIT_MESSAGE } from "../../workspace/config.ts";

export interface Commit {
  readonly hash: string;
  readonly subject: string;
}

/** One line of `git log --oneline`: a short or full hash, a space, the subject. */
const COMMIT_LINE = /^([0-9a-f]{7,40}) (.*)$/u;

/**
 * The candidate's commits, oldest first: the ones made after the start, above the repo's own "starter"
 * commit in the newest-first log. Without a starter line every
 * commit counts. Git's error text (a broken history) yields no commits.
 */
export function commitsOf(gitLog: string | null): readonly Commit[] {
  if (gitLog === null) return [];
  const parsed = gitLog
    .split("\n")
    .map((line) => COMMIT_LINE.exec(line.trim()))
    .filter((match): match is RegExpExecArray => match !== null)
    .map((match) => ({ hash: match[1] ?? "", subject: match[2] ?? "" }));
  const starter = parsed.findIndex((commit) => commit.subject === STARTER_COMMIT_MESSAGE);
  return (starter === -1 ? parsed : parsed.slice(0, starter)).toReversed();
}

/**
 * How many commits the candidate made, for the Commits tile: null when the log was not stored (nothing
 * collected at submit) or holds git's error instead of a history, so the tile says "—" rather than a
 * false 0. An empty log is a repo without commits: 0.
 */
export function commitCount(gitLog: string | null): number | null {
  if (gitLog === null) return null;
  const lines = gitLog.split("\n").filter((line) => line.trim() !== "");
  const isHistory = lines.every((line) => COMMIT_LINE.test(line.trim()));
  return isHistory ? commitsOf(gitLog).length : null;
}

export interface AnswerCount {
  /** Questions whose answer started at least once. */
  readonly answered: number;
  readonly total: number;
}

/** "n/7 accounted for": questions the candidate started answering, out of the challenge's. */
export function walkthroughAnswers(invite: Invite, total: number): AnswerCount {
  if (!hasStatus(invite, "submitted") || invite.state.walkthrough === null) return { answered: 0, total };
  const answered = new Set(invite.state.walkthrough.questions.filter((asked) => asked.answerStartedAtMs !== null).map((asked) => asked.index));
  return { answered: Math.min(answered.size, total), total };
}

const sameContent = (a: SubmittedFile, b: SubmittedFile) => a.bytes === b.bytes && a.content === b.content;

/**
 * How many submitted files are new or changed against the starter. Null when the submission could
 * not be read; the starter alone (nothing read) counts every submitted file as touched.
 */
export function filesTouched(submitted: readonly SubmittedFile[] | null, starter: readonly SubmittedFile[]): number | null {
  if (submitted === null) return null;
  const before = new Map(starter.map((file) => [file.path, file]));
  return submitted.filter((file) => {
    const original = before.get(file.path);
    return original === undefined || !sameContent(file, original);
  }).length;
}
