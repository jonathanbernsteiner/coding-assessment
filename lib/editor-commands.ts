/**
 * The editor and OS pickers on the workspace page, and the commands they show. Pure and free of
 * Node imports: the browser renders them. The editors: VS Code (default), Cursor, Browser, SSH.
 */
export const EDITORS = [
  { id: "vscode", label: "VS Code" },
  { id: "cursor", label: "Cursor" },
  { id: "browser", label: "Browser" },
  { id: "ssh", label: "SSH" },
] as const;
export type EditorId = (typeof EDITORS)[number]["id"];
export type DesktopEditorId = Exclude<EditorId, "browser">;
export const DEFAULT_EDITOR: EditorId = "vscode";

export const OPERATING_SYSTEMS = [
  { id: "macos", label: "macOS" },
  { id: "windows", label: "Windows" },
  { id: "linux", label: "Linux" },
] as const;
export type OsId = (typeof OPERATING_SYSTEMS)[number]["id"];
const DEFAULT_OS: OsId = "macos";

/** The client's published name; until it is on npm, npx runs the tarball the app serves. */
export const CLIENT_PACKAGE = "coding-assessment";
export const CLIENT_TARBALL_PATH = `/${CLIENT_PACKAGE}.tgz`;
/**
 * The client's former name. The app
 * still serves /coding-challenge.tgz, the same client under that name and bin, so a page opened
 * before the rename keeps working (scripts/pack-client.ts).
 */
export const LEGACY_CLIENT_PACKAGE = "coding-challenge";
/** The server the client talks to when no --server is given (cli/src/constants.ts DEFAULT_SERVER). */
export const CLIENT_DEFAULT_SERVER = "https://coding-assessment.example.com";

/** Where npx gets the client and which app it talks to. */
export interface ClientSource {
  readonly packageSpec: string;
  /** Null for the client's default server. */
  readonly server: string | null;
}

export function clientSourceFor(origin: string): ClientSource {
  return { packageSpec: `${origin}${CLIENT_TARBALL_PATH}`, server: origin === CLIENT_DEFAULT_SERVER ? null : origin };
}

const serverFlag = (source: ClientSource) => (source.server === null ? "" : ` --server ${source.server}`);

/**
 * How each OS runs npx, so the line works as pasted. npx keeps the client in the user's own npm cache:
 * nothing goes into a global folder, so no sudo, however Node.js was installed.
 * - macOS and Linux: plain npx.
 * - Windows: `npx.cmd`. PowerShell, the default terminal, would pick npm's npx.ps1 shim, which Windows'
 *   default script policy (Restricted) refuses to run; the .cmd shim runs in PowerShell and Command Prompt alike.
 */
const NPX: Readonly<Record<OsId, string>> = { macos: "npx -y", windows: "npx.cmd -y", linux: "npx -y" };

/** `npx -y <app>/coding-assessment.tgz <arguments>`: the latest client, run once, the way the OS's shell runs npx. */
function clientCommand(source: ClientSource, os: OsId, args: string): string {
  return `${NPX[os]} ${source.packageSpec} ${args}${serverFlag(source)}`;
}

/** `npx -y <app>/coding-assessment.tgz connect <token> --ide vscode`: one line. */
export function connectCommand(source: ClientSource, token: string, editor: DesktopEditorId, os: OsId = DEFAULT_OS): string {
  return clientCommand(source, os, `connect ${token} --ide ${editor}`);
}

/** The label above the connect command, per desktop choice. */
export const CONNECT_LABEL: Readonly<Record<DesktopEditorId, string>> = {
  vscode: "Open the workspace with VS Code",
  cursor: "Open the workspace with Cursor",
  ssh: "Connect to the workspace over SSH",
};

/** The challenge's app listens on uvicorn's default port. */
export const APP_PORT = 8000;

/** `npx -y <package> forward <token> --port 8000`: the browser editor's way to see the app on localhost, for the OS's shell as the connect line. */
export function forwardCommand(source: ClientSource, token: string, os: OsId = DEFAULT_OS): string {
  return clientCommand(source, os, `forward ${token} --port ${APP_PORT}`);
}

/** Guesses the candidate's OS from the browser; falls back to macOS. */
export function detectOs(platform: string): OsId {
  const value = platform.toLowerCase();
  if (/windows|win32|win64/.test(value)) return "windows";
  if (value.includes("linux") || value.includes("x11") || value.includes("cros")) return "linux";
  return DEFAULT_OS;
}
