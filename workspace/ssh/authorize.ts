import { runScript } from "../run-script.ts";
import { getSandbox } from "../sandbox.ts";
import { sessionStatus } from "../status.ts";
import { WorkspaceGoneError } from "../collect.ts";
import { AUTHORIZED_KEY_OPTIONS, AUTHORIZED_KEYS_PATH } from "./config.ts";

// The key arrives in KEY_LINE (validated by the app), never inside the script text. Re-adding a key is a no-op.
const AUTHORIZE_SCRIPT = `
mkdir -p "$(dirname ${AUTHORIZED_KEYS_PATH})"
chmod 700 "$(dirname ${AUTHORIZED_KEYS_PATH})"
touch ${AUTHORIZED_KEYS_PATH}
chmod 600 ${AUTHORIZED_KEYS_PATH}
grep -qxF "$KEY_LINE" ${AUTHORIZED_KEYS_PATH} || printf '%s\\n' "$KEY_LINE" >> ${AUTHORIZED_KEYS_PATH}
`;

/** Lets a candidate's public key log in to the workspace over SSH. */
export async function authorizeKey(sandboxId: string, publicKey: string): Promise<void> {
  const sandbox = await getSandbox(sandboxId);
  const status = sessionStatus(sandbox);
  if (status !== "running") throw new WorkspaceGoneError(`Sandbox ${sandboxId} is ${status}, no key can be added`);
  await runScript(sandbox, "Authorize SSH key", AUTHORIZE_SCRIPT, {
    env: { KEY_LINE: `${AUTHORIZED_KEY_OPTIONS} ${publicKey}` },
  });
}
