/**
 * The bash Live activity runs inside a workspace (workspace/capture.ts), on demand and once more at the
 * submit, and the shell setup that keeps the terminal history live. One command prints three marked
 * sections, read by lib/capture/parse.ts:
 *   commits  `git log` with each commit's own date and changed lines (lib/review/commit-log.ts), the newest 500
 *   edits    every file that differs from the starter commit, with its modification time
 *   history  the shell history the terminals append after each command (with times), when it is on: its
 *            last MAX_HISTORY_BYTES and of those the last MAX_HISTORY_LINES (a candidate's history is theirs to grow)
 * Pure: strings only.
 */
import { TARBALL_EXCLUDES } from "../../workspace/config.ts";
import { COMMIT_LOG_FORMAT } from "../review/commit-log.ts";
import { MAX_HISTORY_BYTES, MAX_LOG_BYTES, MAX_LOG_COMMITS } from "../submission/limits.ts";

export const CAPTURE_MARKER = "@@assess-capture";
export const CAPTURE_SECTIONS = ["commits", "edits", "history", "end"] as const;
export type CaptureSection = (typeof CAPTURE_SECTIONS)[number];
export const SECTION_STATES = ["ok", "error", "off"] as const;
export type SectionState = (typeof SECTION_STATES)[number];

/** Files listed at most: an untracked node_modules must not flood the read. */
export const MAX_EDITED_FILES = 500;
/** Rebuildable folders (a venv, Python's bytecode caches) are no edits: the submission leaves them out too. */
const NOT_EDITS = `(^|/)(${TARBALL_EXCLUDES.map((name) => name.replaceAll(".", "\\.")).join("|")})(/|$)`;
/** History lines read at most (a time line and a command line per command). */
export const MAX_HISTORY_LINES = 4_000;

/** The line in ~/.bashrc that says the terminals keep their history live (and since when this workspace has it). */
export const LIVE_HISTORY_MARKER = "# assess: live shell history";

export interface ShellPaths {
  /** ~/.bashrc of the workspace user. */
  readonly bashrc: string;
  /** Where the terminals append their history. */
  readonly historyFile: string;
}

/**
 * Appended once to ~/.bashrc at boot (the browser editor's terminals and SSH login shells both read it):
 * each command is appended to the history file with its time as soon as it ran, instead of when the
 * shell exits. Keeps any PROMPT_COMMAND already set.
 */
export function liveHistoryScript({ bashrc, historyFile }: ShellPaths): string {
  return `
grep -qF '${LIVE_HISTORY_MARKER}' '${bashrc}' 2>/dev/null && exit 0
cat >> '${bashrc}' <<'ASSESSMENT_HISTORY'
${LIVE_HISTORY_MARKER}: each terminal command is written to the history file as it runs (the review's Live activity reads it)
export HISTFILE='${historyFile}' HISTTIMEFORMAT='%F %T '
shopt -s histappend
case "\${PROMPT_COMMAND-}" in *"history -a"*) ;; *) PROMPT_COMMAND="history -a\${PROMPT_COMMAND:+; \${PROMPT_COMMAND}}" ;; esac
ASSESSMENT_HISTORY
`;
}

/** The capture: never fails as a whole; a section that cannot be read says "error" or "off". */
export function captureScript(repoDir: string, { bashrc, historyFile }: ShellPaths): string {
  const marker = (section: CaptureSection, state: SectionState | null = null) => `echo '${CAPTURE_MARKER} ${section}${state === null ? "" : ` ${state}`}'`;
  return `
set +eu +o pipefail
repo='${repoDir}'
root=''
if git -C "$repo" rev-parse --git-dir >/dev/null 2>&1; then
  ${marker("commits", "ok")}
  git -C "$repo" log -n ${MAX_LOG_COMMITS} --format='${COMMIT_LOG_FORMAT}' --numstat 2>/dev/null | head -c ${MAX_LOG_BYTES}
  root=$(git -C "$repo" rev-list --max-parents=0 HEAD 2>/dev/null | tail -n 1)
else
  ${marker("commits", "error")}
fi
if [ -n "$root" ] && cd "$repo"; then
  ${marker("edits", "ok")}
  { git -c core.quotepath=off diff --name-only "$root" -- ; git -c core.quotepath=off ls-files --others --exclude-standard; } 2>/dev/null \\
    | grep -Ev '${NOT_EDITS}' | sort -u | head -n ${MAX_EDITED_FILES} | tr '\\n' '\\0' | xargs -0 -r stat --printf='%Y\\t%n\\n' 2>/dev/null
else
  ${marker("edits", "error")}
fi
if grep -qF '${LIVE_HISTORY_MARKER}' '${bashrc}' 2>/dev/null; then
  ${marker("history", "ok")}
  tail -c ${MAX_HISTORY_BYTES} '${historyFile}' 2>/dev/null | tail -n ${MAX_HISTORY_LINES}
else
  ${marker("history", "off")}
fi
${marker("end")}
exit 0
`;
}
