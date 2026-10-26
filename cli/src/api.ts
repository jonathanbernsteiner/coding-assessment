import { CLIENT_NAME, CLIENT_VERSION, REQUEST_TIMEOUT_MS } from "./constants.ts";
import { ClientError, errorMessage } from "./errors.ts";

/** What the app answers when a key is registered (POST /api/ssh/<token>). */
export interface Registration {
  readonly user: string;
  readonly remoteDir: string;
  /** The task's README inside remoteDir, opened with the folder; null when the server sends none. */
  readonly readmePath: string | null;
  readonly bridgeUrl: string;
  readonly hostKey: string;
  readonly endsAt: Date;
}

const HOST_KEY_PATTERN = /^ssh-ed25519 [A-Za-z0-9+/]+={0,2}$/;
const USER_PATTERN = /^[a-z_][a-z0-9_-]*$/;

/** A file inside the folder, never outside it; anything else is left out (the folder still opens). */
function readmeIn(remoteDir: string, readmePath: unknown): string | null {
  if (typeof readmePath !== "string" || !readmePath.startsWith(`${remoteDir}/`)) return null;
  const inside = readmePath.slice(remoteDir.length + 1).split("/");
  return inside.some((segment) => segment === "" || segment === "." || segment === "..") ? null : readmePath;
}

function parseRegistration(body: unknown): Registration {
  const data = ((body as { data?: unknown } | null)?.data ?? null) as Record<string, unknown> | null;
  const { user, remoteDir, readmePath, bridgeUrl, hostKey, endsAt } = data ?? {};
  const ends = typeof endsAt === "string" ? new Date(endsAt) : null;
  const isValid =
    typeof user === "string" && USER_PATTERN.test(user) &&
    typeof remoteDir === "string" && remoteDir.startsWith("/") &&
    typeof bridgeUrl === "string" && URL.canParse(bridgeUrl) && new URL(bridgeUrl).protocol === "wss:" &&
    typeof hostKey === "string" && HOST_KEY_PATTERN.test(hostKey) &&
    ends !== null && !Number.isNaN(ends.getTime());
  if (!isValid || ends === null) throw new ClientError("The assessment server sent an answer this client does not understand. Please update the command from your assessment page.");
  return { user, remoteDir, readmePath: readmeIn(remoteDir, readmePath), bridgeUrl, hostKey, endsAt: ends };
}

/** The hosted app and its Previews ("coding-assessment-<id or git-branch>-<team>.vercel.app"): the only servers that get the bypass secret. */
const OWN_ORIGINS: readonly RegExp[] = [/^https:\/\/coding-assessment\.example\.com$/u, /^https:\/\/coding-assessment-[a-z0-9-]+-example-team\.vercel\.app$/u];
const isOwnOrigin = (server: string) => URL.canParse(server) && OWN_ORIGINS.some((origin) => origin.test(new URL(server).origin));

/** A protected Vercel Preview of the app needs its bypass secret; candidates never set this, and it never goes to another --server. */
const bypassHeader = (server: string): Record<string, string> => {
  const secret = process.env.CODING_ASSESSMENT_BYPASS;
  return secret && isOwnOrigin(server) ? { "x-vercel-protection-bypass": secret } : {};
};

/** Registers this machine's public key with the workspace; the first connect starts the clock. */
export async function registerKey(server: string, token: string, publicKey: string): Promise<Registration> {
  const response = await fetch(new URL(`/api/ssh/${token}`, server), {
    method: "POST",
    headers: { "content-type": "application/json", "user-agent": `${CLIENT_NAME}/${CLIENT_VERSION}`, ...bypassHeader(server) },
    body: JSON.stringify({ publicKey }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  }).catch((error: unknown) => {
    throw new ClientError(`Could not reach ${server}: ${errorMessage(error)}`);
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = (body as { error?: unknown } | null)?.error;
    throw new ClientError(typeof message === "string" ? message : `The assessment server answered ${response.status}.`);
  }
  return parseRegistration(body);
}
