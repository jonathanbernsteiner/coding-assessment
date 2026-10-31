/** The words Live activity's rows and honesty lines are built from (the panel's own labels: components/capture/texts.ts). */
import type { SessionCommit } from "../review/commit-log.ts";
import { plural } from "../format/plural.ts";


export const CAPTURE_ROW_TEXT = {
  prompt: (tool: string, firstWords: string) => `Prompted ${tool}: ${firstWords}`,
  promptDetail: (chars: number) => `${chars} chars`,
  commit: (subject: string) => `Committed "${subject}"`,
  commitDetail: (commit: SessionCommit) => `${commit.hash} · +${commit.added} −${commit.removed} · ${plural(commit.files, "file")}`,
  command: (text: string) => `Ran ${text}`,
  edit: (paths: readonly string[]) => `Edited ${paths.join(", ")}`,
  editDetail: (files: number) => plural(files, "file"),
  aiWrite: (tool: string, paths: readonly string[]) => (paths.length === 0 ? `${tool} changed a file` : `${tool} wrote ${paths.join(", ")}`),
  aiWriteDetail: (call: string) => `${call} tool call`,
} as const;

/**
 * Why a stream has nothing to show: what was not received, that it is not a
 * finding about the candidate, and what still counts.
 */
export const CAPTURE_MISSING_TEXT = {
  commandsOff:
    "Coding Assessment received no command stream from this workspace. This says nothing about the candidate: the workspace was started before terminal commands were captured. Commits, AI prompts and file edits are unaffected.",
  commitsUnreadable: "Coding Assessment could not read the git history of this workspace (it was removed or rewritten). This alone says nothing about the candidate: file edits and AI prompts are unaffected.",
  editsUnreadable:
    "Coding Assessment could not compare this workspace with the starter (its git history was removed or rewritten), so file edits are not shown. This alone says nothing about the candidate.",
  promptsUnreadable: "The AI tools' logs could not be read from this workspace just now; the next read tries again. This says nothing about the candidate.",
  storedBeforeCapture:
    "This submission was stored before Coding Assessment kept file edits and terminal commands. This says nothing about the candidate: commits and AI prompts are unaffected.",
  /**
   * No commits.txt: the date only when the submit predates it, and the git log's count, the Commits tile's, so the map's missing commits do not read as none.
   */
  noCommitLog: (isBeforeLog: boolean, gitLogCommits: number | null) =>
    `No dated commit log was stored for this submission${isBeforeLog ? " (an older submission)" : ""}${gitLogCommits === null ? "" : gitLogCommits === 1 ? ", so its 1 commit (the Commits tile, from the git log) is not on the map" : `, so its ${gitLogCommits} commits (the Commits tile, from the git log) are not on the map`}. This says nothing about the candidate.`,
  noPromptsRecord: "No AI prompts record was stored for this submission. This says nothing about the candidate.",
} as const;

/** The route's answer when there is nothing to read right now. */
export const CAPTURE_UNAVAILABLE_TEXT = {
  resetting: "The workspace is being reset. Live activity continues once it is back.",
  submitting: "The work is being collected. The stored activity shows once the submit is done.",
  noWorkspace: "No workspace is running, so there is nothing live to read.",
  gone: "The workspace is no longer running, so there is nothing live to read.",
  failed: "The workspace could not be read just now. The next read tries again.",
  notStarted: "The candidate has not started yet.",
  nothingCollected: "Nothing could be collected at the submit, so there is no stored activity to show.",
  withdrawn: "Withdrawn: the workspace was stopped, nothing more is recorded.",
} as const;
