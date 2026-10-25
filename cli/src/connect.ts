import { mkdir, readFile, writeFile } from "node:fs/promises";
import { registerKey, type Registration } from "./api.ts";
import { writeConnection } from "./connection.ts";
import { CLIENT_NAME, type Ide, MIN_NODE_MAJOR } from "./constants.ts";
import { nodeOpenDeps } from "./editor-deps.ts";
import { type OpenDeps, openRemoteFolder, requireEditor } from "./editor-open.ts";
import { EDITORS } from "./editors.ts";
import { ClientError } from "./errors.ts";
import { installClient, scheduleRemoval } from "./install.ts";
import { generateSshKeyPair, type SshKeyPair } from "./keys.ts";
import { aliasFor, type AliasPaths, aliasPaths, type ClientPaths, pathArguments } from "./paths.ts";
import { addHost, removeExpiredHosts } from "./ssh-config-file.ts";
import { runSsh } from "./ssh-session.ts";

const PRIVATE_DIR_MODE = 0o700;
const PRIVATE_FILE_MODE = 0o600;

export interface ConnectOptions {
  readonly token: string;
  readonly ide: Ide;
  readonly server: string;
}

function requireModernNode(): void {
  const major = Number(process.versions.node.split(".")[0]);
  if (major < MIN_NODE_MAJOR || typeof WebSocket === "undefined") {
    throw new ClientError(`${CLIENT_NAME} needs Node.js ${MIN_NODE_MAJOR} or newer; this is ${process.version}. Please update Node.js and run the command again.`);
  }
}

/** One key pair per invite and machine: a second connect reuses it. */
async function loadOrCreateKeys(files: AliasPaths, alias: string): Promise<SshKeyPair> {
  const existing = await Promise.all([readFile(files.privateKey, "utf8"), readFile(files.publicKey, "utf8")]).catch(() => null);
  if (existing !== null) return { privateKey: existing[0], publicKey: existing[1].trim() };
  const keys = generateSshKeyPair(alias);
  await mkdir(files.dir, { recursive: true, mode: PRIVATE_DIR_MODE });
  await writeFile(files.privateKey, keys.privateKey, { mode: PRIVATE_FILE_MODE });
  await writeFile(files.publicKey, `${keys.publicKey}\n`, { mode: PRIVATE_FILE_MODE });
  return keys;
}

async function writeHost(paths: ClientPaths, alias: string, registration: Registration): Promise<string> {
  const files = aliasPaths(paths, alias);
  await writeFile(files.knownHosts, `${alias} ${registration.hostKey}\n`, { mode: PRIVATE_FILE_MODE });
  await writeConnection(files.connection, { alias, bridgeUrl: registration.bridgeUrl, expiresAt: registration.endsAt });
  const mainPath = await installClient(paths);
  await addHost(paths, {
    alias,
    user: registration.user,
    identityFile: files.privateKey,
    knownHostsFile: files.knownHosts,
    proxyCommand: [process.execPath, mainPath, "proxy", alias, ...pathArguments(paths)],
    expiresAt: registration.endsAt,
  });
  return mainPath;
}

function summary(paths: ClientPaths, alias: string, registration: Registration, mainPath: string): string {
  const sshCommand = paths.isCustomSshConfig ? `ssh -F "${paths.sshConfig}" ${alias}` : `ssh ${alias}`;
  return [
    `Connected: your Coding Assessment workspace is "${alias}" in ${paths.sshConfig}, until ${registration.endsAt.toLocaleTimeString()}.`,
    `  Terminal:   ${sshCommand}`,
    `  Folder:     ${registration.remoteDir}`,
    ...(registration.readmePath === null ? [] : [`  Task:       ${registration.readmePath}`]),
    `  Disconnect: "${process.execPath}" "${mainPath}" disconnect`,
    "Nothing on this machine is recorded. The entry removes itself when your time is up.",
    "",
  ].join("\n");
}

async function openIde(ide: Ide, paths: ClientPaths, alias: string, registration: Registration, openDeps: OpenDeps): Promise<void> {
  if (ide === "ssh") {
    if (process.stdin.isTTY && process.stdout.isTTY) process.exitCode = await runSsh(alias, paths.isCustomSshConfig ? paths.sshConfig : null);
    return;
  }
  if (paths.isCustomSshConfig) {
    process.stdout.write(`Custom SSH config in use: ${EDITORS[ide].name} finds ${alias} only if its remote.SSH.configFile setting points at ${paths.sshConfig}.\n`);
  }
  await openRemoteFolder(ide, { alias, dir: registration.remoteDir, readme: registration.readmePath }, openDeps);
}

export interface ConnectedHost {
  readonly alias: string;
  readonly registration: Registration;
}

/** Registers this machine's key, writes the SSH alias and schedules its removal. Starts the clock. */
export async function connectHost(paths: ClientPaths, token: string, server: string): Promise<ConnectedHost> {
  requireModernNode();
  await removeExpiredHosts(paths, new Date());
  const alias = aliasFor(token);
  const keys = await loadOrCreateKeys(aliasPaths(paths, alias), alias);
  const registration = await registerKey(server, token, keys.publicKey);
  const mainPath = await writeHost(paths, alias, registration);
  scheduleRemoval(mainPath, alias, pathArguments(paths));
  process.stdout.write(summary(paths, alias, registration, mainPath));
  return { alias, registration };
}

/** connect: the SSH alias, then the chosen editor on the repo folder. */
export async function connect(paths: ClientPaths, options: ConnectOptions, openDeps: OpenDeps = nodeOpenDeps()): Promise<void> {
  // Before the key is registered, which starts the clock: a missing editor costs the candidate no time.
  if (options.ide !== "ssh") await requireEditor(options.ide, openDeps);
  const { alias, registration } = await connectHost(paths, options.token, options.server);
  await openIde(options.ide, paths, alias, registration, openDeps);
}
