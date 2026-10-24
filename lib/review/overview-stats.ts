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
 * The candidate's commits, oldest first. The log is newest first; the starter commit at its end is
 * the repo's own, not the candidate's. Git's error text (a broken history) yields no commits.
 */
export function commitsOf(gitLog: string | null): readonly Commit[] {
  if (gitLog === null) return [];
  const parsed = gitLog
    .split("\n")
    .map((line) => COMMIT_LINE.exec(line.trim()))
    .filter((match): match is RegExpExecArray => match !== null)
    .map((match) => ({ hash: match[1] ?? "", subject: match[2] ?? "" }));
  const last = parsed.at(-1);
  const own = last?.subject === STARTER_COMMIT_MESSAGE ? parsed.slice(0, -1) : parsed;
  return own.toReversed();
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
