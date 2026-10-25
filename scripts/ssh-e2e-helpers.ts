/** Pieces of the SSH end to end run: the app's two routes in process, the client, ssh with a private config. */
import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { readFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { homedir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import * as openRoute from "../app/c/[token]/open/route.ts";
import * as sshRoute from "../app/api/ssh/[token]/route.ts";
import { CLIENT_TARBALL_PATH } from "../lib/editor-commands.ts";

const run = promisify(execFile);
const SSH_TIMEOUT_MS = 60_000;

async function bodyOf(request: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

/** Calls the real route handlers, as Next.js would, behind a plain HTTP server. */
async function handle(incoming: IncomingMessage, outgoing: ServerResponse, origin: string): Promise<void> {
  const url = new URL(incoming.url ?? "/", origin);
  const method = incoming.method ?? "GET";
  const body = method === "GET" ? undefined : new Uint8Array(await bodyOf(incoming));
  const request = new Request(url, { method, headers: incoming.headers as Record<string, string>, body });
  if (url.pathname === CLIENT_TARBALL_PATH) {
    outgoing.writeHead(200, { "content-type": "application/gzip" });
    outgoing.end(await readFile(join("public", CLIENT_TARBALL_PATH)));
    return;
  }
  const ssh = /^\/api\/ssh\/([^/]+)$/.exec(url.pathname);
  const open = /^\/c\/([^/]+)\/open$/.exec(url.pathname);
  const response = ssh
    ? await sshRoute.POST(request, { params: Promise.resolve({ token: ssh[1] ?? "" }) })
    : open
      ? await openRoute.GET(request, { params: Promise.resolve({ token: open[1] ?? "" }) })
      : new Response("not found", { status: 404 });
  outgoing.writeHead(response.status, Object.fromEntries(response.headers));
  outgoing.end(Buffer.from(await response.arrayBuffer()));
}

export async function startAppRoutes(): Promise<{ readonly origin: string; readonly server: Server }> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  server.on("request", (incoming, outgoing) => {
    handle(incoming, outgoing, origin).catch((error: unknown) => outgoing.writeHead(500).end(String(error)));
  });
  return { origin, server };
}

export interface ClientEnv {
  readonly home: string;
  readonly sshConfig: string;
  /** Set: run the packed client through npx from this URL (with a private npm cache), as candidates do. */
  readonly packed: { readonly tarballUrl: string; readonly npmCache: string } | null;
}

const clientEnv = (env: ClientEnv) => ({
  ...process.env,
  CODING_ASSESSMENT_HOME: env.home,
  CODING_ASSESSMENT_SSH_CONFIG: env.sshConfig,
  ...(env.packed === null ? {} : { npm_config_cache: env.packed.npmCache }),
});

/** The client from the repo (as `pnpm client …` does), or packed through npx; its files go to a temp folder. */
function clientCommand(env: ClientEnv, args: readonly string[]): { readonly file: string; readonly args: readonly string[] } {
  if (env.packed === null) return { file: process.execPath, args: ["cli/src/main.ts", ...args] };
  return { file: "npx", args: ["-y", env.packed.tarballUrl, ...args] };
}

export async function runClient(env: ClientEnv, args: readonly string[]): Promise<string> {
  const command = clientCommand(env, args);
  const { stdout } = await run(command.file, [...command.args], { env: clientEnv(env), timeout: SSH_TIMEOUT_MS });
  return stdout;
}

/** The client's forward command, left running until the returned stop() is called. */
export function startForward(env: ClientEnv, args: readonly string[]): { readonly stop: () => void; readonly output: () => string } {
  const command = clientCommand(env, ["forward", ...args]);
  const child = spawn(command.file, [...command.args], { env: clientEnv(env), stdio: ["ignore", "pipe", "pipe"] });
  const chunks: Buffer[] = [];
  child.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
  child.stderr.on("data", (chunk: Buffer) => chunks.push(chunk));
  return { stop: () => child.kill(), output: () => Buffer.concat(chunks).toString("utf8").trim() };
}

/** An interactive terminal on the workspace (ssh -tt, as an editor's terminal is), left open until stop(); its screen is kept. */
export function startTerminal(env: ClientEnv, alias: string): { readonly stop: () => void; readonly output: () => string } {
  const child = spawn("ssh", ["-F", env.sshConfig, "-o", "BatchMode=yes", "-tt", alias, "sleep 600"], { stdio: ["pipe", "pipe", "pipe"] });
  const chunks: Buffer[] = [];
  child.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
  child.stderr.on("data", (chunk: Buffer) => chunks.push(chunk));
  return { stop: () => child.kill(), output: () => Buffer.concat(chunks).toString("utf8") };
}

/** ssh with the private config only: the owner's ~/.ssh is never read for hosts or written. */
export async function ssh(env: ClientEnv, alias: string, command: string): Promise<string> {
  const result = await run("ssh", ["-F", env.sshConfig, "-o", "BatchMode=yes", alias, command], { timeout: SSH_TIMEOUT_MS }).catch(
    (error: { code?: number; signal?: string; stderr?: string }) => {
      throw new Error(`ssh ${alias} "${command}" failed (exit ${error.code ?? "?"}, signal ${error.signal ?? "none"}): ${error.stderr ?? ""}`);
    },
  );
  return result.stdout;
}

/** Hash of ~/.ssh/config (or "missing"), to prove the run never touched it. */
export async function ownSshConfigHash(): Promise<string> {
  const text = await readFile(join(homedir(), ".ssh", "config")).catch(() => null);
  return text === null ? "missing" : createHash("sha256").update(text).digest("hex");
}

export async function timed<T>(times: Map<string, number>, label: string, work: () => Promise<T>): Promise<T> {
  const start = performance.now();
  const result = await work();
  times.set(label, performance.now() - start);
  return result;
}
