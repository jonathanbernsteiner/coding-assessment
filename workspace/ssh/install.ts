import type { Sandbox } from "@vercel/sandbox";
import { repoDirOf } from "../config.ts";
import { runScript } from "../run-script.ts";
import { BRIDGE_SOURCE } from "./bridge-source.ts";
import { SANDBOX_HOME, SSH_BRIDGE_DIR, SSH_BRIDGE_SCRIPT, SSHD_CONFIG_PATH, WS_PACKAGE } from "./config.ts";
import { SSHD_CONFIG } from "./sshd-config.ts";

// The package's own host keys would end up in the snapshot and be shared by every workspace: removed.
const SSHD_INSTALL_SCRIPT = `
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq --no-install-recommends openssh-server >/dev/null
rm -f /etc/ssh/ssh_host_*
printf '%s' "$SSHD_CONFIG" > ${SSHD_CONFIG_PATH}
`;

const BRIDGE_INSTALL_SCRIPT = `
mkdir -p ${SSH_BRIDGE_DIR}
cd ${SSH_BRIDGE_DIR}
printf '{ "private": true }\\n' > package.json
npm install --silent --no-audit --no-fund ${WS_PACKAGE}
printf '%s' "$BRIDGE_SOURCE" > ${SSH_BRIDGE_SCRIPT}
`;

// SSH sessions get what the browser editor's terminal gets: this PATH (sshd would start from a bare
// default, without the npm and uv tool folders the AI CLIs live in) with the repo's Python first.
// A login shell (plain ssh) starts in the repo; editors open the folder themselves.
const shellProfileScript = (repoDir: string) => `
printf 'export VIRTUAL_ENV=%s\nexport PATH="%s/bin:%s"\n' "${repoDir}/.venv" "${repoDir}/.venv" "$PATH" >> ${SANDBOX_HOME}/.bashrc
cat >> ${SANDBOX_HOME}/.profile <<'PROFILE'
[ -f "$HOME/.bashrc" ] && . "$HOME/.bashrc"
[ "$PWD" = "$HOME" ] && cd ${repoDir}
PROFILE
`;

/** Installs sshd (not started), the WebSocket bridge and the shell profile for the challenge's repo. Runs once, before the snapshot. */
export async function installSshAccess(sandbox: Sandbox, challengeId: string): Promise<void> {
  await runScript(sandbox, "Install sshd", SSHD_INSTALL_SCRIPT, { sudo: true, env: { SSHD_CONFIG } });
  await runScript(sandbox, "Install SSH bridge", BRIDGE_INSTALL_SCRIPT, { env: { BRIDGE_SOURCE } });
  await runScript(sandbox, "Write shell profile", shellProfileScript(repoDirOf(challengeId)));
}
