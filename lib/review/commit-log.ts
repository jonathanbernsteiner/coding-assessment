/**
 * The session's commits as the Timeline shows them ("Commit · message · +7 / -7 ·
 * 4 files · hash"), read from the `git log --numstat` the submit stores (workspace/collect.ts).
 * Commit times are the commit's own date, written by the candidate's git. Pure.
 */
import { STARTER_COMMIT_MESSAGE } from "../../workspace/config.ts";

/** One record per commit, opened by \x1e; the fields split by \x1f: short hash, author date (ISO), subject. */
export const COMMIT_LOG_FORMAT = "%x1e%h%x1f%aI%x1f%s";
const RECORD = "\u001e";
const FIELD = "\u001f";
/** A --numstat line: added, removed ("-" for a binary file), path. */
const NUMSTAT = /^(\d+|-)\t(\d+|-)\t(.+)$/u;
const SHORT_HASH = /^[0-9a-f]{4,40}$/u;

export interface SessionCommit {
  readonly hash: string;
  /** The commit's own date, as ISO; null when git gave none it could read. */
  readonly at: string | null;
  readonly subject: string;
  readonly added: number;
  readonly removed: number;
  readonly files: number;
}

const count = (value: string | undefined) => (value === undefined || value === "-" ? 0 : Number(value));

function commitOf(record: string): SessionCommit | null {
  const [head = "", ...lines] = record.split("\n");
  const [hash = "", date = "", ...subject] = head.split(FIELD);
  if (!SHORT_HASH.test(hash)) return null;
  const stats = lines.map((line) => NUMSTAT.exec(line.trim())).filter((match): match is RegExpExecArray => match !== null);
  const at = Number.isNaN(Date.parse(date)) ? null : new Date(date).toISOString();
  return {
    hash,
    at,
    subject: subject.join(FIELD),
    added: stats.reduce((sum, match) => sum + count(match[1]), 0),
    removed: stats.reduce((sum, match) => sum + count(match[2]), 0),
    files: stats.length,
  };
}

/**
 * The commits made after the start, newest first: the ones above the repo's own "starter" commit.
 * Null when no log was stored.
 */
export function parseCommitLog(text: string | null): readonly SessionCommit[] | null {
  if (text === null) return null;
  const commits = text
    .split(RECORD)
    .map((record) => commitOf(record.trim()))
    .filter((commit): commit is SessionCommit => commit !== null);
  const starter = commits.findIndex((commit) => commit.subject === STARTER_COMMIT_MESSAGE);
  return starter === -1 ? commits : commits.slice(0, starter);
}
