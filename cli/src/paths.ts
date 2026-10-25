import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ALIAS_PREFIX, ALIAS_TOKEN_CHARS } from "./constants.ts";

/** Where the client keeps its files and which SSH config it edits. */
export interface ClientPaths {
  /** ~/.coding-assessment: keys, known_hosts and connection details per alias, plus a copy of the client. */
  readonly stateDir: string;
  readonly sshConfig: string;
  /** True when CODING_ASSESSMENT_SSH_CONFIG points away from ~/.ssh/config (tests): ssh then needs -F. */
  readonly isCustomSshConfig: boolean;
  /** The copy of the client that the SSH config's ProxyCommand runs. */
  readonly clientDir: string;
}

const defaultSshConfig = () => join(homedir(), ".ssh", "config");

/**
 * CODING_ASSESSMENT_HOME and CODING_ASSESSMENT_SSH_CONFIG move everything away from the real home (tests).
 * The ProxyCommand and the removal timer get the same two paths as arguments (`overrides`), because
 * ssh and editors start them without this environment.
 */
export function clientPaths(
  env: Readonly<Record<string, string | undefined>> = process.env,
  overrides: { readonly home: string | null; readonly sshConfig: string | null } = { home: null, sshConfig: null },
): ClientPaths {
  const stateDir = overrides.home ?? (env.CODING_ASSESSMENT_HOME || join(homedir(), ".coding-assessment"));
  const sshConfig = overrides.sshConfig ?? (env.CODING_ASSESSMENT_SSH_CONFIG || defaultSshConfig());
  return { stateDir, sshConfig, isCustomSshConfig: sshConfig !== defaultSshConfig(), clientDir: join(stateDir, "client") };
}

/** The arguments that point proxy and expire at these paths. */
export function pathArguments(paths: ClientPaths): readonly string[] {
  return ["--home", paths.stateDir, "--ssh-config", paths.sshConfig];
}

export interface AliasPaths {
  readonly dir: string;
  readonly privateKey: string;
  readonly publicKey: string;
  readonly knownHosts: string;
  readonly connection: string;
}

export function aliasPaths(paths: ClientPaths, alias: string): AliasPaths {
  const dir = join(paths.stateDir, alias);
  return {
    dir,
    privateKey: join(dir, "id_ed25519"),
    publicKey: join(dir, "id_ed25519.pub"),
    knownHosts: join(dir, "known_hosts"),
    connection: join(dir, "connection.json"),
  };
}

export function aliasFor(token: string): string {
  return `${ALIAS_PREFIX}${token.slice(0, ALIAS_TOKEN_CHARS)}`;
}

/** The folder this client runs from (dist/ when installed, src/ from the repo). */
export function runningClientDir(): string {
  return dirname(fileURLToPath(import.meta.url));
}
