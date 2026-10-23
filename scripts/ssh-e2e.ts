import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { aliasFor } from "../cli/src/paths.ts";
import { loadConfig } from "../lib/config.ts";
import { errorMessage } from "../lib/log.ts";
import { bootWorkspace, createInvite, type Deps, submitAssessment } from "../lib/services/index.ts";
import { createLocalStores } from "../lib/storage/stores.ts";
import { createSandboxGateway } from "../lib/workspace-gateway.ts";
import { CLIENT_TARBALL_PATH } from "../lib/editor-commands.ts";
import { REPO_DIR } from "../workspace/config.ts";
import { stopWorkspace } from "../workspace/stop.ts";
import { check, trackingGateway } from "./e2e-checks.ts";
import { type ClientEnv, ownSshConfigHash, runClient, ssh, startAppRoutes, startForward, timed } from "./ssh-e2e-helpers.ts";

const NOTES = "# Notes\\n\\nWritten over SSH from a desktop editor session.\\n";
const FORWARD_PORT = 8000;
const FORWARD_ATTEMPTS = 40;
const FORWARD_POLL_MS = 500;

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

async function runFlow(deps: Deps, env: ClientEnv, origin: string, times: Map<string, number>): Promise<void> {
  const token = await invite(deps);
  const alias = aliasFor(token);
  await timed(times, "boot", () => bootWorkspace(deps, token));
  check((await clockOf(deps, token)) === null, "after boot the clock has not started");

  const connected = await timed(times, "connect", () => runClient(env, ["connect", token, "--ide", "ssh", "--server", origin]));
  check(connected.includes(alias), `connect wrote the alias ${alias}`);
  check((await clockOf(deps, token)) !== null, "the first connect started the clock");
  await workInWorkspace(env, alias, times);
  await checkForward(env, alias, token, origin);

  const open = await fetch(`${origin}/c/${token}/open`, { redirect: "manual" });
  check(open.status === 303 && (open.headers.get("location") ?? "").includes("tkn="), "Open workspace redirects to the browser editor");

  const submitted = await timed(times, "submit", () => submitAssessment(deps, token, "candidate"));
  const notesKey = submitted.state.status === "submitted" ? submitted.state.submission?.notes?.key : undefined;
  const notes = notesKey === undefined ? null : await deps.artifacts.get(notesKey);
  check(notes?.toString("utf8") === NOTES.replaceAll("\\n", "\n"), "submit stored the NOTES.md written over SSH");
  const refused = await ssh(env, alias, "true").then(() => false, () => true);
  check(refused, "after submit the workspace no longer accepts SSH");

  await runClient(env, ["disconnect", token]);
  check(!(await readFile(env.sshConfig, "utf8")).includes(alias), "disconnect removed the block");
  check(await stat(env.home).then(() => false, () => true), "disconnect removed the keys and the client copy");
}

async function main(): Promise<void> {
  const config = loadConfig();
  if (config.snapshotId === undefined) throw new Error("Set WORKSPACE_SNAPSHOT_ID to a snapshot with sshd (pnpm snapshots)");
  const folder = await mkdtemp(join(tmpdir(), "ssh-e2e-"));
  process.env.DATA_DIR = join(folder, "data");
  const tracked = trackingGateway(createSandboxGateway({ snapshotId: config.snapshotId }));
  const deps: Deps = { ...createLocalStores(process.env.DATA_DIR), workspaces: tracked.gateway, now: () => new Date(), timeLimitMs: config.timeLimitMs };
  const before = await ownSshConfigHash();
  const { origin, server } = await startAppRoutes();
  const packed = process.argv.includes("--packed") ? { tarballUrl: `${origin}${CLIENT_TARBALL_PATH}`, npmCache: join(folder, "npm-cache") } : null;
  const env: ClientEnv = { home: join(folder, "home"), sshConfig: join(folder, "ssh_config"), packed };
  console.log(`  client: ${packed === null ? "cli/src from the repo" : `npx ${packed.tarballUrl}`}`);
  const times = new Map<string, number>();
  try {
    await runFlow(deps, env, origin, times);
    check((await ownSshConfigHash()) === before, "~/.ssh/config untouched");
    times.forEach((ms, label) => console.log(`  ${label}: ${(ms / 1_000).toFixed(1)}s`));
  } finally {
    server.close();
    await Promise.allSettled(tracked.created().map((id) => stopWorkspace(id)));
    console.log(`  cleanup: stop requested for ${tracked.created().length} sandbox(es)`);
    await rm(folder, { recursive: true, force: true });
  }
}

main().catch((error: unknown) => {
  console.error(`SSH end to end failed.\n${errorMessage(error)}`);
  process.exitCode = 1;
});
