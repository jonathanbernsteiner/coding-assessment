import type { Sandbox } from "@vercel/sandbox";
import { AI_CLIS, OPENVSCODE_DIR, OPENVSCODE_TARBALL_URL, OPENVSCODE_VERSION } from "./config.ts";
import { runScript } from "./run-script.ts";

const OPENVSCODE_INSTALL_SCRIPT = `
mkdir -p ${OPENVSCODE_DIR}
curl -fsSL ${OPENVSCODE_TARBALL_URL} | tar -xz -C ${OPENVSCODE_DIR} --strip-components=1
test -x ${OPENVSCODE_DIR}/bin/openvscode-server
`;

export async function installOpenVscode(sandbox: Sandbox): Promise<void> {
  await runScript(sandbox, `Install OpenVSCode Server ${OPENVSCODE_VERSION}`, OPENVSCODE_INSTALL_SCRIPT);
}

/** The universal image may already ship these CLIs; install only what is missing. */
const AI_CLI_INSTALL_SCRIPT = AI_CLIS.map(
  ({ bin, npmPackage }) => `command -v ${bin} >/dev/null || npm install -g --silent ${npmPackage}`,
).join("\n");

export async function installAiClis(sandbox: Sandbox): Promise<void> {
  const names = AI_CLIS.map(({ npmPackage }) => npmPackage).join(", ");
  await runScript(sandbox, `Install ${names}`, AI_CLI_INSTALL_SCRIPT);
}
