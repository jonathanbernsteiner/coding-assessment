import type { Sandbox } from "@vercel/sandbox";
import { AI_CLIS, OPENVSCODE_DIR, OPENVSCODE_TARBALL_URL, OPENVSCODE_VERSION } from "./config.ts";
import { runScript } from "./run-script.ts";
import { DEFAULT_SETTINGS_SCRIPT } from "./vscode-defaults.ts";

/** Installs the server with its default settings, so every snapshot boots with them. */
export const OPENVSCODE_INSTALL_SCRIPT = `
mkdir -p ${OPENVSCODE_DIR}
curl -fsSL ${OPENVSCODE_TARBALL_URL} | tar -xz -C ${OPENVSCODE_DIR} --strip-components=1
test -x ${OPENVSCODE_DIR}/bin/openvscode-server
${DEFAULT_SETTINGS_SCRIPT}`;

export async function installOpenVscode(sandbox: Sandbox): Promise<void> {
  await runScript(sandbox, `Install OpenVSCode Server ${OPENVSCODE_VERSION}`, OPENVSCODE_INSTALL_SCRIPT);
}

/** The universal image may already ship some of these CLIs; install only what is missing, then check all. */
const AI_CLI_INSTALL_SCRIPT = [
  ...AI_CLIS.map(({ bin, install }) => `command -v ${bin} >/dev/null || { ${install}; }`),
  ...AI_CLIS.map(({ bin }) => `command -v ${bin} >/dev/null`),
].join("\n");

export async function installAiClis(sandbox: Sandbox): Promise<void> {
  const names = AI_CLIS.map(({ label }) => label).join(", ");
  await runScript(sandbox, `Install ${names}`, AI_CLI_INSTALL_SCRIPT);
}
