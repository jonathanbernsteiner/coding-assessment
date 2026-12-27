/**
 * End to end for desktop editors against a real Vercel Sandbox, from this machine:
 * boot -> clock waits -> `coding-assessment connect --ide ssh` (the app's real route) -> clock runs ->
 * ssh with a private config: tools, NOTES.md, commit -> forward a port -> browser open route ->
 * submit -> ssh refused -> disconnect. The owner's ~/.ssh is checked to be untouched.
 * Stops every sandbox it started, also on failure.
 *
 *   pnpm e2e:ssh            (needs VERCEL_OIDC_TOKEN and WORKSPACE_SNAPSHOT_ID_LIBRARY_LOANS with sshd in .env.local or the shell)
 *   pnpm e2e:ssh --packed   (the client as candidates get it: npx on the tarball, after pnpm build:client)
 *   pnpm e2e:ssh --preview <url>   (the routes of a deployed Preview, through its bypass secret, on the
 *                                   hosted Supabase; the test invite is deleted with its files at the end)
 */
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { aliasFor } from "../cli/src/paths.ts";
import { timeLimitsWith } from "../lib/challenges/clocks.ts";
import { DEFAULT_CHALLENGE_ID } from "../lib/challenges/registry.ts";
import { loadConfig, snapshotEnvName } from "../lib/config.ts";
import { errorMessage } from "../lib/log.ts";
import { bootWorkspace, CLOSING_NOTICES, createInvite, type Deps, submitAssessment } from "../lib/services/index.ts";
import { createLocalStores, type Stores } from "../lib/storage/stores.ts";
import { createSandboxGateway } from "../lib/workspace-gateway.ts";
import { CLIENT_TARBALL_PATH } from "../lib/editor-commands.ts";
import { repoDirOf } from "../workspace/config.ts";
import { hostedStores, previewSecrets, removeTestInvite } from "./hosted.ts";
import { stopWorkspace } from "../workspace/stop.ts";
import { check, trackingGateway } from "./e2e-checks.ts";
import { type ClientEnv, ownSshConfigHash, runClient, ssh, startAppRoutes, startForward, startTerminal, timed } from "./ssh-e2e-helpers.ts";

const NOTES = "# Notes\\n\\nWritten over SSH from a desktop editor session.\\n";
/** The SSH flow runs on the default challenge's workspace. */
const REPO_DIR = repoDirOf(DEFAULT_CHALLENGE_ID);
const FORWARD_PORT = 8000;
const FORWARD_ATTEMPTS = 40;
const FORWARD_POLL_MS = 500;
/** Time for the terminal's ssh session to get its pty before the submit stops the sandbox. */
const TERMINAL_SETTLE_MS = 3_000;

/** The forwarded page, once the tunnel is up; null if it never answers. */
async function fetchForwarded(attempt = 1): Promise<string | null> {
  const page = await fetch(`http://127.0.0.1:${FORWARD_PORT}/`).then((response) => response.text(), () => null);
  if (page !== null || attempt >= FORWARD_ATTEMPTS) return page;
  await new Promise((resolve) => setTimeout(resolve, FORWARD_POLL_MS));
  return fetchForwarded(attempt + 1);
}

async function invite(deps: Deps): Promise<string> {
  return (await createInvite(deps, { name: "SSH E2E Candidate", email: "ssh-e2e@example.com" })).token;
}

/** Where the routes run: in this process on local stores, or on a deployed Preview with the hosted stores. */
interface Target {
  readonly origin: string;
  readonly stores: Stores;
  /** Headers every request to the app needs (the Preview's bypass secret). */
  readonly headers: Readonly<Record<string, string>>;
  readonly close: () => void;
  /** After the run: hosted test data is deleted; local data goes with the temp folder. */
  readonly forget: (token: string) => Promise<void>;
}

async function localTarget(folder: string): Promise<Target> {
  process.env.DATA_DIR = join(folder, "data");
  const { origin, server } = await startAppRoutes();
  return { origin, stores: createLocalStores(process.env.DATA_DIR), headers: {}, close: () => server.close(), forget: async () => {} };
}

function previewTarget(url: string): Target {
  const { bypass } = previewSecrets();
  // The client sends it to the protected Preview; candidates never set it.
  process.env.CODING_ASSESSMENT_BYPASS = bypass;
  return { origin: new URL(url).origin, stores: hostedStores(), headers: { "x-vercel-protection-bypass": bypass }, close: () => {}, forget: removeTestInvite };
}

function previewUrl(): string | null {
  const at = process.argv.indexOf("--preview");
  if (at === -1) return null;
  const url = process.argv[at + 1];
  if (url === undefined || !url.startsWith("https://")) throw new Error("--preview needs the Preview's https:// URL");
  return url;
}

async function clockOf(deps: Deps, token: string): Promise<string | null> {
  const found = await deps.invites.findByToken(token);
  return found !== null && "startedAt" in found.state ? found.state.startedAt : null;
}

async function workInWorkspace(env: ClientEnv, alias: string, times: Map<string, number>): Promise<void> {
  const where = await timed(times, "first ssh command", () => ssh(env, alias, "whoami; pwd; python --version"));
  check(where.includes("ubuntu") && where.includes("Python 3.12"), `ssh lands as the workspace user with the repo's Python: ${where.trim().replace(/\n/g, " | ")}`);
  const tools = await ssh(env, alias, "for t in claude codex copilot aider; do command -v $t >/dev/null && echo ok $t; done");
  check(["claude", "codex", "copilot", "aider"].every((tool) => tools.includes(`ok ${tool}`)), `all four AI CLIs on PATH: ${tools.trim().replace(/\n/g, ", ")}`);
  await ssh(env, alias, `cd ${REPO_DIR} && printf "${NOTES}" > NOTES.md && git add NOTES.md && git commit -q -m "notes over ssh" && git log --oneline | head -2`);
  const log = await ssh(env, alias, `cd ${REPO_DIR} && git log --oneline`);
  check(log.includes("notes over ssh") && log.includes("starter"), `commit made over SSH: ${log.trim().replace(/\n/g, " | ")}`);
}

/** The task the editors open with the folder (VS Code and Cursor get it in the same --remote call). */
async function checkReadme(env: ClientEnv, alias: string, connected: string): Promise<void> {
  const readme = /^\s*Task:\s+(\S+)$/m.exec(connected)?.[1] ?? null;
  check(readme === `${REPO_DIR}/README.md`, `connect names the README it opens with the folder: ${readme ?? "none"}`);
  const found = await ssh(env, alias, `test -f ${REPO_DIR}/README.md && head -1 ${REPO_DIR}/README.md`);
  check(found.trim().length > 0, `that README is in the workspace: "${found.trim()}"`);
}

async function checkForward(env: ClientEnv, alias: string, token: string, origin: string): Promise<void> {
  await ssh(env, alias, `nohup python -m http.server ${FORWARD_PORT} --directory ${REPO_DIR} >/tmp/http.log 2>&1 </dev/null & exit 0`);
  const forward = startForward(env, [token, "--port", String(FORWARD_PORT), "--server", origin]);
  try {
    const page = await fetchForwarded();
    check(page?.includes("NOTES.md") === true, `forward: the workspace's port ${FORWARD_PORT} answers on localhost${page === null ? ` (forward said: ${forward.output()})` : ""}`);
  } finally {
    forward.stop();
  }
}

async function runFlow(deps: Deps, env: ClientEnv, target: Target, token: string, times: Map<string, number>): Promise<void> {
  const { origin } = target;
  const alias = aliasFor(token);
  await timed(times, "boot", () => bootWorkspace(deps, token));
  check((await clockOf(deps, token)) === null, "after boot the clock has not started");

  const connected = await timed(times, "connect", () => runClient(env, ["connect", token, "--ide", "ssh", "--server", origin]));
  check(connected.includes(alias), `connect wrote the alias ${alias}`);
  await checkReadme(env, alias, connected);
  check((await clockOf(deps, token)) !== null, "the first connect started the clock");
  await workInWorkspace(env, alias, times);
  await checkForward(env, alias, token, origin);

  const openUrl = `${origin}/c/${token}/open`;
  const prefetched = await fetch(openUrl, { redirect: "manual", headers: target.headers });
  check(prefetched.status === 200 && (await prefetched.text()).includes("tkn="), "a GET of Open workspace (the clock runs) sends the tab on to the browser editor");
  const open = await fetch(openUrl, { method: "POST", redirect: "manual", headers: { ...target.headers, origin } });
  check(open.status === 303 && open.headers.get("location") === openUrl, "Open workspace (a POST) leads to the page that opens the browser editor");

  // An editor's terminal stays open through the submit: it reads why the connection drops.
  const terminal = startTerminal(env, alias);
  await new Promise((resolve) => setTimeout(resolve, TERMINAL_SETTLE_MS));
  const submitted = await timed(times, "submit", () => submitAssessment(deps, token, "candidate"));
  const notesKey = submitted.state.status === "submitted" ? submitted.state.submission?.notes?.key : undefined;
  const notes = notesKey === undefined ? null : await deps.artifacts.get(notesKey);
  check(notes?.toString("utf8") === NOTES.replaceAll("\\n", "\n"), "submit stored the NOTES.md written over SSH");
  const screen = terminal.output();
  terminal.stop();
  check(screen.includes(CLOSING_NOTICES.submitted), `the open terminal shows the closing notice: "${screen.split("\n").find((line) => line.includes("Coding Assessment:"))?.trim() ?? ""}"`);
  const refused = await ssh(env, alias, "true").then(() => null, (error: unknown) => errorMessage(error));
  check(refused !== null, "after submit the workspace no longer accepts SSH");
  check(refused?.includes("If you submitted your assessment, it is closed") === true, "and ssh says why: the assessment was submitted, close the window");

  await runClient(env, ["disconnect", token]);
  check(!(await readFile(env.sshConfig, "utf8")).includes(alias), "disconnect removed the block");
  check(await stat(env.home).then(() => false, () => true), "disconnect removed the keys and the client copy");
}

async function main(): Promise<void> {
  const config = loadConfig();
  const snapshotName = snapshotEnvName(DEFAULT_CHALLENGE_ID);
  if (config.snapshotIds[DEFAULT_CHALLENGE_ID] === undefined) throw new Error(`Set ${snapshotName} to a snapshot with sshd (pnpm snapshots)`);
  const folder = await mkdtemp(join(tmpdir(), "ssh-e2e-"));
  const preview = previewUrl();
  const target = preview === null ? await localTarget(folder) : previewTarget(preview);
  const tracked = trackingGateway(createSandboxGateway({ snapshotIds: config.snapshotIds }));
  const deps: Deps = { ...target.stores, workspaces: tracked.gateway, now: () => new Date(), timeLimitMsOf: timeLimitsWith(config.clocks) };
  const before = await ownSshConfigHash();
  const packed = process.argv.includes("--packed") ? { tarballUrl: `${target.origin}${CLIENT_TARBALL_PATH}`, npmCache: join(folder, "npm-cache") } : null;
  const env: ClientEnv = { home: join(folder, "home"), sshConfig: join(folder, "ssh_config"), packed };
  console.log(`  app: ${target.origin}; client: ${packed === null ? "cli/src from the repo" : `npx ${packed.tarballUrl}`}`);
  const times = new Map<string, number>();
  const token = await invite(deps);
  try {
    await runFlow(deps, env, target, token, times);
    check((await ownSshConfigHash()) === before, "~/.ssh/config untouched");
    times.forEach((ms, label) => console.log(`  ${label}: ${(ms / 1_000).toFixed(1)}s`));
  } finally {
    target.close();
    await Promise.allSettled(tracked.created().map((id) => stopWorkspace(id)));
    console.log(`  cleanup: stop requested for ${tracked.created().length} sandbox(es)`);
    await target.forget(token);
    await rm(folder, { recursive: true, force: true });
  }
}

main().catch((error: unknown) => {
  console.error(`SSH end to end failed.\n${errorMessage(error)}`);
  process.exitCode = 1;
});
