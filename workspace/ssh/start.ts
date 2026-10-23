import { randomBytes } from "node:crypto";
import type { Sandbox } from "@vercel/sandbox";
import { errorMessage, runScript } from "../run-script.ts";
import {
  BRIDGE_READY_POLL_SECONDS,
  BRIDGE_READY_TIMEOUT_SECONDS,
  BRIDGE_SECRET_BYTES,
  SSH_BRIDGE_DIR,
  SSH_BRIDGE_LOG,
  SSH_BRIDGE_PORT,
  SSH_BRIDGE_SCRIPT,
  SSH_HOST_KEY_PATH,
  SSHD_CONFIG_PATH,
  SSHD_LOG,
} from "./config.ts";

/** What a desktop editor needs to reach the workspace. */
export interface SshAccess {
  /** wss:// URL of the bridge; its path is a fresh secret per boot. */
  readonly bridgeUrl: string;
  /** "ssh-ed25519 AAAA…", for the client's known_hosts. */
  readonly hostKey: string;
}

// A fresh host key per boot, then sshd (it daemonizes itself). Prints the public host key.
const START_SSHD_SCRIPT = `
rm -f ${SSH_HOST_KEY_PATH} ${SSH_HOST_KEY_PATH}.pub
ssh-keygen -q -t ed25519 -N '' -C assess-workspace -f ${SSH_HOST_KEY_PATH}
mkdir -p /run/sshd
/usr/sbin/sshd -t -f ${SSHD_CONFIG_PATH}
/usr/sbin/sshd -f ${SSHD_CONFIG_PATH} -E ${SSHD_LOG}
cat ${SSH_HOST_KEY_PATH}.pub
`;

const READY_ATTEMPTS = Math.ceil(BRIDGE_READY_TIMEOUT_SECONDS / BRIDGE_READY_POLL_SECONDS);

// The bridge answers plain HTTP with a 404 once it listens.
const WAIT_FOR_BRIDGE_SCRIPT = `
for _ in $(seq 1 ${READY_ATTEMPTS}); do
  if curl -s -o /dev/null http://127.0.0.1:${SSH_BRIDGE_PORT}/; then exit 0; fi
  sleep ${BRIDGE_READY_POLL_SECONDS}
done
echo "SSH bridge did not listen on port ${SSH_BRIDGE_PORT} within ${BRIDGE_READY_TIMEOUT_SECONDS}s. Log:" >&2
tail -n 40 ${SSH_BRIDGE_LOG} >&2 || true
exit 1
`;

/** "ssh-ed25519 AAAA… comment" -> "ssh-ed25519 AAAA…" */
function hostKeyFrom(output: string): string {
  const [type, key] = output.trim().split(/\s+/);
  if (type !== "ssh-ed25519" || key === undefined) throw new Error(`Unexpected SSH host key output: ${output.slice(0, 200)}`);
  return `${type} ${key}`;
}

async function startBridge(sandbox: Sandbox, path: string): Promise<void> {
  const launch = `cd ${SSH_BRIDGE_DIR} && exec node ${SSH_BRIDGE_SCRIPT} >${SSH_BRIDGE_LOG} 2>&1`;
  await sandbox
    .runCommand({
      cmd: "bash",
      args: ["-c", launch],
      env: { BRIDGE_PORT: String(SSH_BRIDGE_PORT), BRIDGE_PATH: path },
      detached: true,
    })
    .catch((error: unknown) => {
      throw new Error(`Start SSH bridge: command could not run (${errorMessage(error)})`, { cause: error });
    });
  await runScript(sandbox, "Wait for SSH bridge", WAIT_FOR_BRIDGE_SCRIPT);
}

/** Starts sshd and the bridge on a booted workspace. The bridge path is a fresh secret per boot. */
export async function startSshAccess(sandbox: Sandbox): Promise<SshAccess> {
  const hostKey = hostKeyFrom(await runScript(sandbox, "Start sshd", START_SSHD_SCRIPT, { sudo: true }));
  const path = `/${randomBytes(BRIDGE_SECRET_BYTES).toString("hex")}`;
  await startBridge(sandbox, path);
  const bridgeUrl = new URL(path, sandbox.domain(SSH_BRIDGE_PORT));
  bridgeUrl.protocol = "wss:";
  return { bridgeUrl: bridgeUrl.toString(), hostKey };
}
