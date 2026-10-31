/**
 * The app as the client sees it, for the Windows client check (.github/workflows/windows-client.yml):
 * serves the packed client at /coding-assessment.tgz, so the check runs the line a candidate pastes
 * (`npx.cmd -y <origin>/coding-assessment.tgz connect …`), and answers the key registration as
 * POST /api/ssh/<token> does. Its bridge is a closed port: the check reaches the ProxyCommand, never
 * a workspace. A token starting with "cdcd" gets a clock that ends in seconds (the expiry check).
 * GET /registrations says how many keys were registered, so a refused connect can be shown to have
 * stopped before the server.
 *
 *   node scripts/windows-client/fake-app.ts <tarball> <port>
 */
import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { generateSshKeyPair } from "../../cli/src/keys.ts";

const MINUTE_MS = 60_000;
const DEFAULT_CLOCK_MS = 30 * MINUTE_MS;
const SHORT_CLOCK_MS = 5_000;
const SHORT_CLOCK_PREFIX = "cdcd";
/** Nothing listens on the discard port: the proxy's WebSocket fails at once. */
const BRIDGE_URL = "wss://127.0.0.1:9/bridge";
const REMOTE_DIR = "/vercel/sandbox/library-loans";
const SSH_PATH = /^\/api\/ssh\/([0-9a-f]{64})$/;

const [tarballPath, portArg] = process.argv.slice(2);
if (tarballPath === undefined || portArg === undefined) throw new Error("Usage: node scripts/windows-client/fake-app.ts <tarball> <port>");
const tarball = await readFile(tarballPath);
const hostKey = generateSshKeyPair("fake-workspace").publicKey.split(" ").slice(0, 2).join(" ");
let registrations: readonly { readonly token: string; readonly publicKey: string }[] = [];

async function bodyOf(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk as Uint8Array));
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
}

function json(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
}

async function register(request: IncomingMessage, response: ServerResponse, token: string): Promise<void> {
  const publicKey = (await bodyOf(request).catch(() => null) as { publicKey?: unknown } | null)?.publicKey;
  if (typeof publicKey !== "string" || !publicKey.startsWith("ssh-ed25519 ")) return json(response, 400, { ok: false, data: null, error: "Not an ed25519 public key." });
  registrations = [...registrations, { token, publicKey }];
  const clockMs = token.startsWith(SHORT_CLOCK_PREFIX) ? SHORT_CLOCK_MS : DEFAULT_CLOCK_MS;
  const data = { user: "vercel-sandbox", remoteDir: REMOTE_DIR, readmePath: `${REMOTE_DIR}/README.md`, bridgeUrl: BRIDGE_URL, hostKey, endsAt: new Date(Date.now() + clockMs).toISOString() };
  json(response, 200, { ok: true, data, error: null });
}

const server = createServer((request, response) => {
  const path = new URL(request.url ?? "/", "http://localhost").pathname;
  const token = SSH_PATH.exec(path)?.[1];
  if (request.method === "GET" && path === "/coding-assessment.tgz") return void response.writeHead(200, { "content-type": "application/gzip" }).end(tarball);
  if (request.method === "GET" && path === "/registrations") return json(response, 200, { count: registrations.length });
  if (request.method === "POST" && token !== undefined) return void register(request, response, token);
  json(response, 404, { ok: false, data: null, error: "Not found." });
});

server.listen(Number(portArg), "127.0.0.1", () => process.stdout.write(`fake app on http://127.0.0.1:${portArg}\n`));
