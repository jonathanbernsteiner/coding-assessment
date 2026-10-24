import { randomUUID } from "node:crypto";
import { DEFAULT_CHALLENGE_ID } from "../lib/challenges/registry.ts";
import { notesPathOf, repoDirOf } from "../workspace/config.ts";
import { readNotes } from "../workspace/read-notes.ts";
import { runScript } from "../workspace/run-script.ts";
import { getSandbox } from "../workspace/sandbox.ts";

/** OpenVSCode's workbench page carries this meta tag id. */
const WORKBENCH_MARKER = "vscode-workbench-web-configuration";
const HTTP_OK = 200;
const HTTP_FORBIDDEN = 403;
const WEBSOCKET_TIMEOUT_MS = 15_000;
/** The spike runs on the default challenge's workspace. */
const REPO_DIR = repoDirOf(DEFAULT_CHALLENGE_ID);
const NOTES_PATH = notesPathOf(DEFAULT_CHALLENGE_ID);
const TEST_NOTES = "# Notes\n\nSpike test: written inside the sandbox by a shell command.\n";

function isRedirect(status: number): boolean {
  return status >= 300 && status < 400;
}

/**
 * Opens the candidate URL like a browser would: OpenVSCode answers ?tkn= with a
 * cookie and a redirect, so the cookie has to be carried to the second request.
 */
export async function checkEditorPage(url: string): Promise<void> {
  const first = await fetch(url, { redirect: "manual" });
  let page = first;
  if (isRedirect(first.status)) {
    const location = first.headers.get("location");
    if (!location) throw new Error(`Redirect ${first.status} without a Location header`);
    const cookie = first.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
    page = await fetch(new URL(location, url), { headers: { cookie }, redirect: "manual" });
  }
  const html = await page.text();
  if (page.status !== HTTP_OK) throw new Error(`Editor page answered HTTP ${page.status}`);
  if (!html.includes(WORKBENCH_MARKER)) throw new Error("Editor page is not the VS Code workbench");
}

/** Without the token the server must refuse. */
export async function checkTokenRequired(url: string): Promise<void> {
  const response = await fetch(new URL(url).origin, { redirect: "manual" });
  await response.body?.cancel();
  if (response.status !== HTTP_FORBIDDEN) {
    throw new Error(`Expected HTTP ${HTTP_FORBIDDEN} without token, got ${response.status}`);
  }
}

/** VS Code in the browser talks to its server over a WebSocket; the public port must pass the upgrade. */
export async function checkWebSocket(url: string): Promise<void> {
  const page = new URL(url);
  const query = new URLSearchParams({
    tkn: page.searchParams.get("tkn") ?? "",
    reconnectionToken: randomUUID(),
    reconnection: "false",
    skipWebSocketFrames: "false",
  });
  const socketUrl = `wss://${page.host}/?${query.toString()}`;

  await new Promise<void>((resolve, reject) => {
    const socket = new WebSocket(socketUrl);
    const timer = setTimeout(() => {
      socket.close();
      reject(new Error(`WebSocket did not open within ${WEBSOCKET_TIMEOUT_MS}ms`));
    }, WEBSOCKET_TIMEOUT_MS);
    socket.addEventListener("open", () => {
      clearTimeout(timer);
      socket.close();
      resolve();
    });
    socket.addEventListener("error", () => {
      clearTimeout(timer);
      reject(new Error("WebSocket upgrade failed"));
    });
  });
}

const REPO_REPORT_SCRIPT = `
cd ${REPO_DIR}
echo "git log: $(git log --oneline | tr '\\n' ' ')"
echo "git status entries: $(git status --porcelain | wc -l)"
echo "tracked files: $(git ls-files | wc -l)"
echo "venv python: $(.venv/bin/python --version)"
server_path=$(tr '\\0' '\\n' < /proc/$(pgrep -of server-main.js)/environ | sed -n 's/^PATH=//p')
echo "terminal python: $(PATH=$server_path python --version)"
echo "claude: $(claude --version)"
echo "codex: $(codex --version)"
`;

const EXPECTED_REPORT_LINES: readonly RegExp[] = [
  /^git log: \w+ starter $/m,
  /^git status entries: 0$/m,
  /^terminal python: Python 3\.12\./m,
  /^claude: \S+/m,
  /^codex: \S+/m,
];

/** What the candidate finds in the terminal: one clean starter commit, Python 3.12, AI CLIs. */
export async function describeRepo(sandboxId: string): Promise<string> {
  const sandbox = await getSandbox(sandboxId);
  const report = await runScript(sandbox, "Describe repo", REPO_REPORT_SCRIPT);
  const missing = EXPECTED_REPORT_LINES.filter((pattern) => !pattern.test(report));
  if (missing.length > 0) throw new Error(`Repo report is off (${missing.join(", ")}):\n${report}`);
  return report;
}

/** Missing NOTES.md reads as null; one written by a command reads back unchanged. */
export async function checkNotesRoundTrip(sandboxId: string): Promise<void> {
  const before = await readNotes(sandboxId, DEFAULT_CHALLENGE_ID);
  if (before !== null) throw new Error("NOTES.md exists before the candidate wrote it");

  const sandbox = await getSandbox(sandboxId);
  await runScript(sandbox, "Write NOTES.md", `printf '%s' "$NOTES_CONTENT" > ${NOTES_PATH}`, {
    env: { NOTES_CONTENT: TEST_NOTES },
  });

  const after = await readNotes(sandboxId, DEFAULT_CHALLENGE_ID);
  if (after !== TEST_NOTES) throw new Error(`NOTES.md read back differently: ${JSON.stringify(after)}`);
}
