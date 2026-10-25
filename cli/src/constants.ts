/** Names and limits of the coding-assessment client. No dependencies: it also runs as an SSH ProxyCommand. */
export const CLIENT_NAME = "coding-assessment";
/** The client's former name: SSH config blocks it wrote still carry it and are still ours to remove. */
export const LEGACY_CLIENT_NAME = "coding-challenge";
export const CLIENT_VERSION = "0.1.0";
/** The hosted app; --server points the client at another one (a Preview, localhost). */
export const DEFAULT_SERVER = "https://coding-assessment.example.com";

export const IDES = ["vscode", "cursor", "ssh"] as const;
export type Ide = (typeof IDES)[number];
export const DEFAULT_IDE: Ide = "vscode";

/** forward: the assessment's FastAPI app listens on uvicorn's default port. */
export const DEFAULT_FORWARD_PORT = 8000;
export const MIN_FORWARD_PORT = 1024;
export const MAX_PORT = 65_535;

/** The global WebSocket the proxy needs is stable from Node.js 22. */
export const MIN_NODE_MAJOR = 22;

export const INVITE_TOKEN_PATTERN = /^[0-9a-f]{64}$/;
/** One SSH alias per invite: "assess-" and the start of the token. */
export const ALIAS_PREFIX = "assess-";
export const ALIAS_TOKEN_CHARS = 8;
export const ALIAS_PATTERN = /^assess-[0-9a-f]{8}$/;

/** The block is removed this long after the clock ends, once the workspace has surely stopped. */
export const EXPIRY_GRACE_MS = 60_000;
export const SERVER_ALIVE_INTERVAL_SECONDS = 15;
export const SERVER_ALIVE_COUNT_MAX = 4;
/** The proxy stops reading stdin while this much is still queued on the WebSocket. */
export const PROXY_HIGH_WATER_BYTES = 1_048_576;
export const PROXY_DRAIN_POLL_MS = 10;
export const REQUEST_TIMEOUT_MS = 30_000;
/** `code --list-extensions` answers in seconds; past this the editor's CLI is stuck. */
export const EDITOR_CLI_TIMEOUT_MS = 60_000;
