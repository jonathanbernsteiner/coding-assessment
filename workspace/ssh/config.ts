/**
 * SSH for desktop editors (VS Code, Cursor, a terminal). Vercel Sandbox publishes HTTP(S) ports only,
 * so sshd listens on loopback and a small WebSocket bridge on a published port carries the SSH bytes.
 * The candidate's client is the other end: it runs as the SSH ProxyCommand.
 */

/** The image's default user: owns the repo and runs the browser editor, so SSH sessions see the same files. */
export const SANDBOX_USER = "ubuntu";
export const SANDBOX_HOME = "/vercel";

/** Published port of the WebSocket bridge (the browser editor uses VSCODE_PORT). */
export const SSH_BRIDGE_PORT = 3001;
/** sshd only listens on loopback; the bridge is the one way in from outside. */
export const SSHD_PORT = 2222;

export const SSHD_CONFIG_PATH = "/etc/ssh/assess_sshd_config";
/** Generated on every boot, so no two workspaces (or snapshots) share a host key. */
export const SSH_HOST_KEY_PATH = "/etc/ssh/assess_host_ed25519_key";
export const SSHD_LOG = "/tmp/sshd.log";
export const AUTHORIZED_KEYS_PATH = `${SANDBOX_HOME}/.ssh/authorized_keys`;
/**
 * Per key: no agent or X11 forwarding, no ~/.ssh/rc; a terminal and port forwarding stay on
 * (VS Code Remote-SSH forwards a port to its server).
 */
export const AUTHORIZED_KEY_OPTIONS = "restrict,pty,port-forwarding";

export const SSH_BRIDGE_DIR = "/vercel/ssh-bridge";
export const SSH_BRIDGE_SCRIPT = `${SSH_BRIDGE_DIR}/bridge.mjs`;
export const SSH_BRIDGE_LOG = "/tmp/ssh-bridge.log";
/** The bridge's only dependency, pinned. */
export const WS_PACKAGE = "ws@8.18.3";
/** Random bytes of the bridge's secret path: without it the bridge refuses the WebSocket. */
export const BRIDGE_SECRET_BYTES = 24;
/** The bridge pings every WebSocket this often, so idle editor connections are not dropped by proxies. */
export const BRIDGE_PING_MS = 20_000;
export const BRIDGE_READY_TIMEOUT_SECONDS = 20;
export const BRIDGE_READY_POLL_SECONDS = 0.25;
