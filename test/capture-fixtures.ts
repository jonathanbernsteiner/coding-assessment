/** A capture script output (lib/capture/script.ts) as a workspace prints it, for the Live activity tests. */
import { CAPTURE_MARKER } from "../lib/capture/script.ts";

const RECORD = "\u001e";
const FIELD = "\u001f";
const seconds = (iso: string) => Math.floor(Date.parse(iso) / 1_000);

/** Oct 25, 2026 is PDT (UTC-7): 15:40 PT is 22:40Z. */
export const AT = {
  firstCommit: "2026-10-25T22:20:00.000Z",
  secondCommit: "2026-10-25T22:40:00.000Z",
  status: "2026-10-25T22:30:00.000Z",
  export: "2026-10-25T22:31:00.000Z",
  loop: "2026-10-25T22:32:00.000Z",
  editA: "2026-10-25T22:41:00.000Z",
  editNotes: "2026-10-25T22:43:00.000Z",
  editB: "2026-10-25T23:30:00.000Z",
} as const;

export const FAKE_KEY = "sk-abcdefghijklmnop1234";

const commit = (hash: string, at: string, subject: string, numstat: readonly string[]) => [`${RECORD}${hash}${FIELD}${at}${FIELD}${subject}`, "", ...numstat].join("\n");

export const COMMITS_SECTION = [
  commit("a1b2c3d", AT.secondCommit, "second commit", ["3\t0\tapp/a.py", "1\t1\tNOTES.md"]),
  commit("9f8e7d6", AT.firstCommit, "first commit", ["2\t0\tapp/a.py"]),
  commit("53fc3e5", "2026-10-20T17:00:00.000Z", "starter", ["70\t0\tREADME.md"]),
].join("\n");

export const EDITS_SECTION = [`${seconds(AT.editA)}\tapp/a.py`, `${seconds(AT.editNotes)}\tNOTES.md`, `${seconds(AT.editB)}\tapp/b.py`].join("\n");

export const HISTORY_SECTION = [
  "ls",
  `#${seconds(AT.status)}`,
  "git status --short",
  `#${seconds(AT.export)}`,
  `export OPENAI_API_KEY=${FAKE_KEY}`,
  `#${seconds(AT.loop)}`,
  "for f in a b; do",
  "echo $f",
  "done",
].join("\n");

export interface CaptureTextParts {
  readonly commits?: string | null;
  readonly edits?: string | null;
  readonly history?: string | null;
}

/** null leaves a section's state at error (commits, edits) or off (history). */
export function captureText({ commits = COMMITS_SECTION, edits = EDITS_SECTION, history = HISTORY_SECTION }: CaptureTextParts = {}): string {
  return [
    commits === null ? `${CAPTURE_MARKER} commits error` : `${CAPTURE_MARKER} commits ok\n${commits}`,
    edits === null ? `${CAPTURE_MARKER} edits error` : `${CAPTURE_MARKER} edits ok\n${edits}`,
    history === null ? `${CAPTURE_MARKER} history off` : `${CAPTURE_MARKER} history ok\n${history}`,
    `${CAPTURE_MARKER} end`,
    "",
  ].join("\n");
}
