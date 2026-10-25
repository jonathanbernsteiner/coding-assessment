import { CLIENT_NAME, LEGACY_CLIENT_NAME, SERVER_ALIVE_COUNT_MAX, SERVER_ALIVE_INTERVAL_SECONDS } from "./constants.ts";

/** Everything one alias's block needs. Paths are absolute. */
export interface HostEntry {
  readonly alias: string;
  readonly user: string;
  readonly identityFile: string;
  readonly knownHostsFile: string;
  /** The program and arguments the ProxyCommand runs (node, the client, "proxy", alias). */
  readonly proxyCommand: readonly string[];
  readonly expiresAt: Date;
}

const BEGIN = `# >>> ${CLIENT_NAME}`;
const END = `# <<< ${CLIENT_NAME}`;
/** Blocks are written under the current name; ones the client wrote under its old name are read and removed too. */
const OUR_NAMES = `(?:${CLIENT_NAME}|${LEGACY_CLIENT_NAME})`;
const BEGIN_LINE = new RegExp(`^# >>> ${OUR_NAMES} (\\S+) expires (\\S+)\\s*$`);
const END_LINE = (alias: string) => new RegExp(`^# <<< ${OUR_NAMES} ${alias}$`);

/** ssh_config expands %-tokens in paths and the ProxyCommand: a literal % must be doubled. */
const escapePercent = (value: string) => value.replaceAll("%", "%%");
/** Forward slashes work for OpenSSH on every OS and avoid backslash escapes in ssh_config. */
const portable = (path: string) => escapePercent(path.replaceAll("\\", "/"));
const quoted = (value: string) => `"${portable(value)}"`;

/**
 * The marked block for one alias. It goes at the top of the file, so its settings win over a user's
 * `Host *`; the closing `Host *` returns the lines after it to every host, as they were before.
 */
export function renderBlock(entry: HostEntry): readonly string[] {
  const { alias } = entry;
  return [
    `${BEGIN} ${alias} expires ${entry.expiresAt.toISOString()}`,
    `# Your Coding Assessment assessment workspace. Removed by "${CLIENT_NAME} disconnect" and after your time is up.`,
    `Host ${alias}`,
    `  HostName ${alias}`,
    `  User ${entry.user}`,
    `  IdentityFile ${quoted(entry.identityFile)}`,
    "  IdentitiesOnly yes",
    `  UserKnownHostsFile ${quoted(entry.knownHostsFile)}`,
    `  HostKeyAlias ${alias}`,
    "  StrictHostKeyChecking yes",
    `  ProxyCommand ${entry.proxyCommand.map(quoted).join(" ")}`,
    `  ServerAliveInterval ${SERVER_ALIVE_INTERVAL_SECONDS}`,
    `  ServerAliveCountMax ${SERVER_ALIVE_COUNT_MAX}`,
    "  ForwardAgent no",
    "  ForwardX11 no",
    "  ControlMaster no",
    "  ControlPath none",
    "Host *",
    `${END} ${alias}`,
  ];
}

const lineEnding = (text: string) => (text.includes("\r\n") ? "\r\n" : "\n");
const linesOf = (text: string) => (text === "" ? [] : text.replace(/\r\n/g, "\n").replace(/\n$/, "").split("\n"));
const joinLines = (lines: readonly string[], eol: string) => (lines.length === 0 ? "" : `${lines.join(eol)}${eol}`);

/** The config without this alias's block. Lines outside our markers are never touched. */
export function removeBlock(text: string, alias: string): string {
  const lines = linesOf(text);
  const start = lines.findIndex((line) => BEGIN_LINE.exec(line)?.[1] === alias);
  if (start === -1) return text;
  const endOffset = lines.slice(start).findIndex((line) => END_LINE(alias).test(line.trim()));
  if (endOffset === -1) throw new Error(`The ${CLIENT_NAME} block for ${alias} in your SSH config has no end marker; please remove it by hand.`);
  return joinLines([...lines.slice(0, start), ...lines.slice(start + endOffset + 1)], lineEnding(text));
}

/** The config with this alias's block (replaced if it was there) at the top. */
export function upsertBlock(text: string, entry: HostEntry): string {
  const without = removeBlock(text, entry.alias);
  return joinLines([...renderBlock(entry), ...linesOf(without)], lineEnding(text));
}

export interface MarkedBlock {
  readonly alias: string;
  readonly expiresAt: Date;
}

/** Every block this client wrote, with its expiry. */
export function markedBlocks(text: string): readonly MarkedBlock[] {
  return linesOf(text).flatMap((line) => {
    const match = BEGIN_LINE.exec(line);
    if (match === null) return [];
    const expiresAt = new Date(match[2]);
    return Number.isNaN(expiresAt.getTime()) ? [] : [{ alias: match[1], expiresAt }];
  });
}
