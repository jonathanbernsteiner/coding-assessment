import {
  ALIAS_PATTERN,
  CLIENT_NAME,
  DEFAULT_FORWARD_PORT,
  DEFAULT_IDE,
  DEFAULT_SERVER,
  IDES,
  type Ide,
  INVITE_TOKEN_PATTERN,
  MAX_PORT,
  MIN_FORWARD_PORT,
} from "./constants.ts";
import { ClientError } from "./errors.ts";

export type Command =
  | { readonly kind: "connect"; readonly token: string; readonly ide: Ide; readonly server: string }
  | { readonly kind: "forward"; readonly token: string; readonly port: number; readonly server: string }
  | { readonly kind: "disconnect"; readonly token: string | null }
  | { readonly kind: "proxy"; readonly alias: string; readonly files: FileOptions }
  | { readonly kind: "expire"; readonly alias: string; readonly files: FileOptions }
  | { readonly kind: "help" };

export const USAGE = `Usage:
  ${CLIENT_NAME} connect <token> [--ide vscode|cursor|ssh] [--server <url>]
  ${CLIENT_NAME} forward <token> [--port 8000] [--server <url>]   (open the workspace's app on localhost)
  ${CLIENT_NAME} disconnect [<token>]     (without a token: every Coding Assessment workspace)

connect adds one marked block to ~/.ssh/config and opens your editor on the workspace.
It records nothing on your machine. It installs nothing into your editor, except its Remote - SSH
extension when that is missing and you say yes.`;

/** Where the internal commands (proxy, expire) find the client's files; written into the SSH config by connect. */
export interface FileOptions {
  readonly home: string | null;
  readonly sshConfig: string | null;
}

interface Flags {
  readonly positionals: readonly string[];
  readonly options: Readonly<Record<string, string>>;
}

function splitFlags(args: readonly string[]): Flags {
  const [first, ...rest] = args;
  if (first === undefined) return { positionals: [], options: {} };
  const inline = /^--([a-z-]+)=(.*)$/.exec(first);
  if (inline) return withOption(splitFlags(rest), inline[1], inline[2]);
  if (!first.startsWith("--")) {
    const tail = splitFlags(rest);
    return { ...tail, positionals: [first, ...tail.positionals] };
  }
  const [value, ...after] = rest;
  if (value === undefined || value.startsWith("--")) throw new ClientError(`${first} needs a value.\n\n${USAGE}`);
  return withOption(splitFlags(after), first.slice(2), value);
}

function withOption(flags: Flags, name: string, value: string): Flags {
  return { ...flags, options: { ...flags.options, [name]: value } };
}

function parseToken(raw: string | undefined): string {
  const token = raw?.trim().toLowerCase();
  if (token === undefined || !INVITE_TOKEN_PATTERN.test(token)) {
    throw new ClientError("That is not a valid token. Copy the whole command from your assessment page.");
  }
  return token;
}

function parseIde(raw: string | undefined): Ide {
  if (raw === undefined) return DEFAULT_IDE;
  const ide = IDES.find((candidate) => candidate === raw);
  if (ide === undefined) throw new ClientError(`--ide must be one of ${IDES.join(", ")}, not "${raw}".`);
  return ide;
}

function parseServer(raw: string | undefined): string {
  if (raw === undefined) return DEFAULT_SERVER;
  const url = URL.canParse(raw) ? new URL(raw) : null;
  if (url === null || (url.protocol !== "https:" && url.protocol !== "http:")) {
    throw new ClientError(`--server must be an http(s) URL, not "${raw}".`);
  }
  return url.origin;
}

function parseAlias(raw: string | undefined): string {
  if (raw === undefined || !ALIAS_PATTERN.test(raw)) throw new ClientError(`Not a ${CLIENT_NAME} alias: ${raw ?? "(none)"}`);
  return raw;
}

function parsePort(raw: string | undefined): number {
  if (raw === undefined) return DEFAULT_FORWARD_PORT;
  const port = Number(raw);
  if (!Number.isInteger(port) || port < MIN_FORWARD_PORT || port > MAX_PORT) {
    throw new ClientError(`--port must be a number from ${MIN_FORWARD_PORT} to ${MAX_PORT}, not "${raw}".`);
  }
  return port;
}

const KNOWN_OPTIONS: Readonly<Record<string, readonly string[]>> = {
  connect: ["ide", "server"],
  forward: ["port", "server"],
  proxy: ["home", "ssh-config"],
  expire: ["home", "ssh-config"],
};

const fileOptions = (options: Readonly<Record<string, string>>): FileOptions => ({
  home: options.home ?? null,
  sshConfig: options["ssh-config"] ?? null,
});

/** Parses the command line; throws ClientError with a message the candidate can act on. */
export function parseArgs(args: readonly string[]): Command {
  if (args.includes("--help") || args.includes("-h")) return { kind: "help" };
  const { positionals, options } = splitFlags(args);
  const [name, value] = positionals;
  const unknown = Object.keys(options).filter((option) => !(KNOWN_OPTIONS[name ?? ""] ?? []).includes(option));
  if (unknown.length > 0) throw new ClientError(`Unknown option --${unknown[0]}.\n\n${USAGE}`);
  switch (name) {
    case "connect":
      return { kind: "connect", token: parseToken(value), ide: parseIde(options.ide), server: parseServer(options.server) };
    case "forward":
      return { kind: "forward", token: parseToken(value), port: parsePort(options.port), server: parseServer(options.server) };
    case "disconnect":
      return { kind: "disconnect", token: value === undefined ? null : parseToken(value) };
    case "proxy":
      return { kind: "proxy", alias: parseAlias(value), files: fileOptions(options) };
    case "expire":
      return { kind: "expire", alias: parseAlias(value), files: fileOptions(options) };
    case undefined:
    case "help":
      return { kind: "help" };
    default:
      throw new ClientError(`Unknown command "${name}".\n\n${USAGE}`);
  }
}
