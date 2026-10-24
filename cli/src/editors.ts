import { posix, win32 } from "node:path";
import type { Ide } from "./constants.ts";

export type DesktopIde = Exclude<Ide, "ssh">;

/** What the client needs to know about a desktop editor: its CLI, its Remote SSH extension, where to get it. */
export interface EditorSpec {
  readonly name: string;
  /** The CLI's name on PATH (code.cmd / cursor.cmd on Windows). */
  readonly command: string;
  /** VS Code's Remote - SSH, or Cursor's own fork of it (Microsoft's does not run in Cursor). */
  readonly remoteSshExtension: string;
  readonly downloadUrl: string;
}

export const REMOTE_SSH_NAME = "Remote - SSH";

export const EDITORS: Readonly<Record<DesktopIde, EditorSpec>> = {
  vscode: { name: "VS Code", command: "code", remoteSshExtension: "ms-vscode-remote.remote-ssh", downloadUrl: "https://code.visualstudio.com/download" },
  cursor: { name: "Cursor", command: "cursor", remoteSshExtension: "anysphere.remote-ssh", downloadUrl: "https://cursor.com/downloads" },
};

/** Where the machine's environment and home are, for an OS that may not be this one (tests). */
export interface HostInfo {
  readonly platform: NodeJS.Platform;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly home: string;
}

const MAC_APP_BUNDLES: Readonly<Record<DesktopIde, string>> = { vscode: "Visual Studio Code.app", cursor: "Cursor.app" };
const MAC_BIN_DIR = ["Contents", "Resources", "app", "bin"];

/** Below %LOCALAPPDATA%\Programs (user install) or %ProgramFiles% (system install). */
const WINDOWS_CLI: Readonly<Record<DesktopIde, readonly string[]>> = {
  vscode: ["Microsoft VS Code", "bin", "code.cmd"],
  cursor: ["cursor", "resources", "app", "bin", "cursor.cmd"],
};
const WINDOWS_DEFAULT_PROGRAM_FILES = "C:\\Program Files";

/** The .deb / .rpm packages and the snap. */
const LINUX_CLI: Readonly<Record<DesktopIde, readonly string[]>> = {
  vscode: ["/usr/bin/code", "/usr/share/code/bin/code", "/snap/bin/code"],
  cursor: ["/usr/bin/cursor", "/usr/share/cursor/resources/app/bin/cursor"],
};

/** Cursor's Linux download is also an AppImage, saved under a versioned name wherever the user put it. */
export const appImageDirs = (home: string): readonly string[] =>
  [posix.join(home, "Applications"), posix.join(home, ".local", "bin"), posix.join(home, "Downloads"), "/opt"];
export const CURSOR_APPIMAGE = /^cursor.*\.appimage$/i;

function macLocations(ide: DesktopIde, home: string): readonly string[] {
  const relative = [MAC_APP_BUNDLES[ide], ...MAC_BIN_DIR, EDITORS[ide].command];
  return [posix.join("/Applications", ...relative), posix.join(home, "Applications", ...relative)];
}

function windowsLocations(ide: DesktopIde, host: HostInfo): readonly string[] {
  const localAppData = host.env.LOCALAPPDATA ?? win32.join(host.home, "AppData", "Local");
  const programFiles = host.env.ProgramFiles ?? WINDOWS_DEFAULT_PROGRAM_FILES;
  return [win32.join(localAppData, "Programs", ...WINDOWS_CLI[ide]), win32.join(programFiles, ...WINDOWS_CLI[ide])];
}

/** The places the editor's installer puts its CLI, in the order they are tried after PATH. */
export function installLocations(ide: DesktopIde, host: HostInfo): readonly string[] {
  if (host.platform === "darwin") return macLocations(ide, host.home);
  if (host.platform === "win32") return windowsLocations(ide, host);
  return LINUX_CLI[ide];
}
