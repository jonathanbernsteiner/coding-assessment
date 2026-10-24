import { randomBytes } from "node:crypto";
import type { Sandbox } from "@vercel/sandbox";
import {
  CONNECTION_TOKEN_BYTES,
  OPENVSCODE_DIR,
  OPENVSCODE_LOG,
  repoDirOf,
  VSCODE_PORT,
  VSCODE_READY_POLL_SECONDS,
  VSCODE_READY_TIMEOUT_SECONDS,
} from "./config.ts";
import { errorMessage, runScript } from "./run-script.ts";

const READY_ATTEMPTS = Math.ceil(VSCODE_READY_TIMEOUT_SECONDS / VSCODE_READY_POLL_SECONDS);

export function newConnectionToken(): string {
  return randomBytes(CONNECTION_TOKEN_BYTES).toString("hex");
}

// Any HTTP answer (403 without a token included) means the server is listening.
const WAIT_UNTIL_LISTENING_SCRIPT = `
for _ in $(seq 1 ${READY_ATTEMPTS}); do
  if curl -s -o /dev/null http://127.0.0.1:${VSCODE_PORT}/; then exit 0; fi
  sleep ${VSCODE_READY_POLL_SECONDS}
done
echo "OpenVSCode Server did not listen on port ${VSCODE_PORT} within ${VSCODE_READY_TIMEOUT_SECONDS}s. Log:" >&2
tail -n 40 ${OPENVSCODE_LOG} >&2 || true
exit 1
`;

/** What starting the editor needs: the challenge's repo folder, and fixed extra server flags. */
export interface OpenVscodeOptions {
  readonly challengeId: string;
  /** The walkthrough IDE adds --disable-workspace-trust. */
  readonly extraArgs?: readonly string[];
}

/** Starts OpenVSCode Server on 0.0.0.0 behind the connection token and waits until it listens. */
export async function startOpenVscode(sandbox: Sandbox, token: string, { challengeId, extraArgs = [] }: OpenVscodeOptions): Promise<void> {
  const serverCommand = [
    `${OPENVSCODE_DIR}/bin/openvscode-server`,
    "--host 0.0.0.0",
    `--port ${VSCODE_PORT}`,
    `--connection-token ${token}`,
    "--telemetry-level off",
    ...extraArgs,
  ].join(" ");

  // Terminals inherit the server's environment: put the repo's Python 3.12 venv first,
  // otherwise `python` is the image's 3.14.
  const venv = `${repoDirOf(challengeId)}/.venv`;
  const launch = `export VIRTUAL_ENV=${venv} PATH=${venv}/bin:$PATH; exec ${serverCommand} >${OPENVSCODE_LOG} 2>&1`;

  await sandbox
    .runCommand({ cmd: "bash", args: ["-c", launch], detached: true })
    .catch((error: unknown) => {
      throw new Error(`Start OpenVSCode Server: command could not run (${errorMessage(error)})`, { cause: error });
    });
  await runScript(sandbox, "Wait for OpenVSCode Server", WAIT_UNTIL_LISTENING_SCRIPT);
}

/** The candidate's link: public port URL, token, and the challenge's repo as the opened folder. */
export function workspaceUrl(sandbox: Sandbox, token: string, challengeId: string): string {
  const query = new URLSearchParams({ tkn: token, folder: repoDirOf(challengeId) });
  return `${sandbox.domain(VSCODE_PORT)}/?${query.toString()}`;
}
