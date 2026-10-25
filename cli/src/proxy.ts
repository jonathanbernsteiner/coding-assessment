import { EXPIRY_GRACE_MS, PROXY_DRAIN_POLL_MS, PROXY_HIGH_WATER_BYTES } from "./constants.ts";
import { readConnection } from "./connection.ts";
import { ClientError } from "./errors.ts";
import { aliasPaths, type ClientPaths } from "./paths.ts";
import { removeHost } from "./ssh-config-file.ts";

/** Shown by ssh, and in the editor's Remote - SSH log, when it reconnects to a workspace that has closed. */
const UNREACHABLE = [
  "Could not reach your Coding Assessment workspace.",
  "If you submitted your assessment, it is closed: close this window and go back to your assessment page for the walkthrough.",
  "Otherwise it may have stopped or been reset: run the connect command from your assessment page again.",
].join(" ");

/** stdin to the WebSocket, pausing while too much is still queued for the network. */
function forwardStdin(socket: WebSocket): void {
  const resumeWhenDrained = () => {
    if (socket.bufferedAmount > PROXY_HIGH_WATER_BYTES) setTimeout(resumeWhenDrained, PROXY_DRAIN_POLL_MS);
    else process.stdin.resume();
  };
  process.stdin.on("data", (chunk: Buffer<ArrayBuffer>) => {
    socket.send(chunk);
    if (socket.bufferedAmount <= PROXY_HIGH_WATER_BYTES) return;
    process.stdin.pause();
    setTimeout(resumeWhenDrained, PROXY_DRAIN_POLL_MS);
  });
  process.stdin.on("end", () => socket.close());
  process.stdin.resume();
}

/** Carries ssh's bytes over the WebSocket until either side closes. */
function pipeThrough(url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    socket.binaryType = "arraybuffer";
    process.stdin.pause();
    const state = { isOpen: false };
    socket.addEventListener("open", () => {
      state.isOpen = true;
      forwardStdin(socket);
    });
    socket.addEventListener("message", (event: MessageEvent<ArrayBuffer>) => process.stdout.write(Buffer.from(event.data)));
    socket.addEventListener("close", () => resolve());
    // After the session was up, ssh reports the drop itself; before that, say what to do.
    socket.addEventListener("error", () => (state.isOpen ? resolve() : reject(new ClientError(UNREACHABLE))));
  });
}

/** The SSH ProxyCommand: refuses (and cleans up) once the time is up, otherwise tunnels to the workspace. */
export async function runProxy(paths: ClientPaths, alias: string): Promise<void> {
  const connection = await readConnection(aliasPaths(paths, alias).connection);
  if (Date.now() >= connection.expiresAt.getTime() + EXPIRY_GRACE_MS) {
    await removeHost(paths, alias);
    throw new ClientError("Your assessment time is up and the workspace is closed. Its SSH entry has been removed.");
  }
  await pipeThrough(connection.bridgeUrl);
}
