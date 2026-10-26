/** Live activity's readers: the capture script and its output, the shell history, secret masking, AI writes. */
import { describe, expect, it } from "vitest";
import { aiWritesOf, isWriteCall, writtenPaths } from "../lib/capture/ai-writes.ts";
import { parseCapture, parseShellHistory } from "../lib/capture/parse.ts";
import { redactLines, redactSecrets, SECRET_MASK } from "../lib/capture/redact.ts";
import { captureScript, LIVE_HISTORY_MARKER, liveHistoryScript } from "../lib/capture/script.ts";
import { CAPTURE_MISSING_TEXT } from "../lib/capture/texts.ts";
import type { AiSession } from "../lib/ai-prompts/schema.ts";
import { AT, captureText, FAKE_KEY } from "./capture-fixtures.ts";

const PATHS = { bashrc: "/vercel/.bashrc", historyFile: "/vercel/.bash_history" };

describe("the capture script", () => {
  it("prints the three sections in order and never fails as a whole", () => {
    const script = captureScript("/vercel/sandbox/library-loans", PATHS);
    const markers = [...script.matchAll(/@@assess-capture (\w+)/g)].map((match) => match[1]);
    expect(markers).toEqual(["commits", "commits", "edits", "edits", "history", "history", "end"]);
    expect(script).toContain("set +eu +o pipefail");
    expect(script).toContain("rev-list --max-parents=0 HEAD");
    expect(script).toContain("ls-files --others --exclude-standard");
    expect(script).toContain("stat --printf='%Y\\t%n\\n'");
    // A venv or Python's bytecode caches are no edits (the submission leaves them out too).
    expect(script).toContain("grep -Ev '(^|/)(\\.venv|node_modules|__pycache__|\\.pytest_cache)(/|$)'");
    expect(script).toContain(`grep -qF '${LIVE_HISTORY_MARKER}' '/vercel/.bashrc'`);
    // Bytes first, then lines: one line of megabytes never reaches the server whole.
    expect(script).toContain("tail -c 524288 '/vercel/.bash_history' 2>/dev/null | tail -n 4000");
    expect(script).toContain("log -n 500 --format=");
    expect(script).toContain("--numstat 2>/dev/null | head -c 2097152");
    expect(script.trimEnd().endsWith("exit 0")).toBe(true);
  });

  it("keeps the history live once per workspace and keeps an existing PROMPT_COMMAND", () => {
    const script = liveHistoryScript(PATHS);
    expect(script.indexOf(`grep -qF '${LIVE_HISTORY_MARKER}' '/vercel/.bashrc' 2>/dev/null && exit 0`)).toBeLessThan(script.indexOf("cat >>"));
    expect(script).toContain("export HISTFILE='/vercel/.bash_history' HISTTIMEFORMAT='%F %T '");
    expect(script).toContain("shopt -s histappend");
    expect(script).toContain('PROMPT_COMMAND="history -a${PROMPT_COMMAND:+; ${PROMPT_COMMAND}}"');
    // The block is quoted, so nothing in it expands while it is written.
    expect(script).toContain("<<'ASSESSMENT_HISTORY'");
  });
});

describe("parseCapture", () => {
  it("reads the commits above the starter with their own dates and changed lines", () => {
    const { commits } = parseCapture(captureText());
    expect(commits).toEqual({
      items: [
        { hash: "a1b2c3d", at: AT.secondCommit, subject: "second commit", added: 4, removed: 1, files: 2 },
        { hash: "9f8e7d6", at: AT.firstCommit, subject: "first commit", added: 2, removed: 0, files: 1 },
      ],
    });
  });

  it("reads each file changed against the starter at its last save", () => {
    expect(parseCapture(captureText()).edits).toEqual({
      items: [
        { path: "app/a.py", at: AT.editA },
        { path: "NOTES.md", at: AT.editNotes },
        { path: "app/b.py", at: AT.editB },
      ],
    });
  });

  it("reads the terminal commands with their times, masks secrets and joins a command over several lines", () => {
    expect(parseCapture(captureText()).commands).toEqual({
      items: [
        { at: AT.status, text: "git status --short" },
        { at: AT.export, text: `export OPENAI_API_KEY=${SECRET_MASK}` },
        { at: AT.loop, text: "for f in a b; do echo $f done" },
      ],
    });
  });

  it("names a missing stream instead of counting it as zero", () => {
    const parsed = parseCapture(captureText({ commits: null, edits: null, history: null }));
    expect(parsed.commits).toEqual({ missing: CAPTURE_MISSING_TEXT.commitsUnreadable });
    expect(parsed.edits).toEqual({ missing: CAPTURE_MISSING_TEXT.editsUnreadable });
    expect(parsed.commands).toEqual({ missing: CAPTURE_MISSING_TEXT.commandsOff });
    expect(parseCapture("").commands).toEqual({ missing: CAPTURE_MISSING_TEXT.commandsOff });
  });

  it("tells an empty stream (nothing happened yet) from a missing one", () => {
    const parsed = parseCapture(captureText({ commits: "", edits: "", history: "" }));
    expect(parsed).toEqual({ commits: { items: [] }, edits: { items: [] }, commands: { items: [] } });
  });

  it("leaves out history lines without a time and cuts a very long command", () => {
    const long = "x".repeat(400);
    const commands = parseShellHistory(["pwd", "#1792968600", long]);
    expect(commands).toHaveLength(1);
    expect(commands[0]?.text).toHaveLength(300);
    expect(commands[0]?.text.endsWith("…")).toBe(true);
  });
});

describe("redactSecrets", () => {
  it.each([
    [`export OPENAI_API_KEY=${FAKE_KEY}`, `export OPENAI_API_KEY=${SECRET_MASK}`],
    ['GITHUB_TOKEN="ghp_abc def" gh pr list', `GITHUB_TOKEN=${SECRET_MASK} gh pr list`],
    ["db_password='hunter2' psql", `db_password=${SECRET_MASK} psql`],
    ["claude --api-key abcdef123456", `claude --api-key ${SECRET_MASK}`],
    ["curl --token=abc123 https://x", `curl --token=${SECRET_MASK} https://x`],
    ['curl -H "Authorization: Bearer abcdefgh12345678" x', `curl -H "Authorization: Bearer ${SECRET_MASK}" x`],
    ["echo sk-ant-api03-abcdefghijklmnop", `echo ${SECRET_MASK}`],
    ["echo ghp_aaaaaaaaaaaaaaaaaaaaaaaa", `echo ${SECRET_MASK}`],
    ["aws configure set AKIAABCDEFGHIJKLMNOP", `aws configure set ${SECRET_MASK}`],
  ])("masks %s", (command, masked) => {
    expect(redactSecrets(command)).toBe(masked);
  });

  it("leaves ordinary commands alone", () => {
    for (const command of ["git status --short", "uv run pytest -k lookup", "cat app/core/report.py | head -1", "git commit -m 'sk is short'"]) expect(redactSecrets(command)).toBe(command);
  });

  it("masks every line of a text that is stored", () => {
    expect(redactLines(`a\nexport API_KEY=${FAKE_KEY}\nb`)).toBe(`a\nexport API_KEY=${SECRET_MASK}\nb`);
  });
});

describe("AI writes", () => {
  const session = (tool: AiSession["tool"], calls: AiSession["messages"][number]["toolCalls"], at: string | null = AT.editA): AiSession => ({
    tool,
    sessionId: `${tool}-1`,
    startedAt: at,
    messages: [{ role: "user", at, text: "write the notes", toolCalls: [] }, { role: "assistant", at, text: "", toolCalls: calls }],
  });

  it("counts the calls that write a file and names the files inside the repo", () => {
    expect(writtenPaths({ name: "Write", input: "file_path: /vercel/sandbox/library-loans/NOTES.md" })).toEqual(["NOTES.md"]);
    expect(writtenPaths({ name: "Edit", input: "file_path: /vercel/sandbox/library-loans/app/a.py · description: x" })).toEqual(["app/a.py"]);
    expect(writtenPaths({ name: "apply_patch", input: "*** Begin Patch\n*** Update File: NOTES.md\n+x\n*** Add File: app/new.py\n+y\n*** End Patch" })).toEqual(["NOTES.md", "app/new.py"]);
    // Codex 0.16x wraps the patch in its exec tool as quoted code: the newlines come escaped.
    expect(writtenPaths({ name: "exec", input: 'apply_patch("*** Begin Patch\\n*** Update File: /vercel/sandbox/library-loans/NOTES.md\\n@@\\n+x\\n*** End Patch")' })).toEqual(["NOTES.md"]);
    expect(isWriteCall({ name: "shell", input: "apply_patch <<'EOF'\n*** Begin Patch\n*** Update File: a.py\n*** End Patch\nEOF" })).toBe(true);
    expect(isWriteCall({ name: "Read", input: "file_path: app/a.py" })).toBe(false);
    expect(isWriteCall({ name: "Bash", input: "ls" })).toBe(false);
  });

  it("lists every timed write with its tool; a reply without a time is left out", () => {
    const writes = aiWritesOf([session("claude-code", [{ name: "Write", input: "file_path: /vercel/sandbox/library-loans/NOTES.md" }, { name: "Read", input: "file_path: x" }]), session("codex", [{ name: "apply_patch", input: "*** Update File: a.py" }], null)]);
    expect(writes).toEqual([{ key: "claude-code:claude-code-1:1:0", at: AT.editA, tool: "claude-code", call: "Write", paths: ["NOTES.md"] }]);
  });
});
