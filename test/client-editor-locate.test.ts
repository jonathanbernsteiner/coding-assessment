/** The client finds the editor's CLI before asking what it is: PATH first, then where its installer puts it. */
import { describe, expect, it } from "vitest";
import { type FileProbe, locateEditor, type LocateContext } from "../cli/src/editor-locate.ts";
import { spawnPlan } from "../cli/src/editor-process.ts";
import type { DesktopIde } from "../cli/src/editors.ts";

const MAC_HOME = "/Users/ada";
const LINUX_HOME = "/home/ada";
const WIN_HOME = "C:\\Users\\ada";
const MAC_CODE = "/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code";
const MAC_CURSOR = "/Applications/Cursor.app/Contents/Resources/app/bin/cursor";
const WIN_LOCAL = "C:\\Users\\ada\\AppData\\Local";
const WIN_CODE = `${WIN_LOCAL}\\Programs\\Microsoft VS Code\\bin\\code.cmd`;
const WIN_CURSOR = `${WIN_LOCAL}\\Programs\\cursor\\resources\\app\\bin\\cursor.cmd`;

/** A machine with exactly these executables and folder listings. */
function fakeProbe(executables: readonly string[], dirs: Readonly<Record<string, readonly string[]>> = {}): FileProbe {
  return { isExecutable: async (path) => executables.includes(path), listDir: async (path) => dirs[path] ?? [] };
}

const mac = (executables: readonly string[], path = "/usr/bin:/bin:/usr/sbin"): LocateContext => ({
  platform: "darwin", env: { PATH: path }, home: MAC_HOME, probe: fakeProbe(executables),
});
const windows = (executables: readonly string[], path = "C:\\Windows\\system32;C:\\Windows"): LocateContext => ({
  platform: "win32", env: { Path: path, LOCALAPPDATA: WIN_LOCAL, ProgramFiles: "C:\\Program Files" }, home: WIN_HOME, probe: fakeProbe(executables),
});
const linux = (executables: readonly string[], dirs: Readonly<Record<string, readonly string[]>> = {}): LocateContext => ({
  platform: "linux", env: { PATH: "/usr/local/bin:/bin" }, home: LINUX_HOME, probe: fakeProbe(executables, dirs),
});

const locate = (ide: DesktopIde, context: LocateContext) => locateEditor(ide, context);

describe("finding the editor's CLI on macOS", () => {
  it("finds VS Code in /Applications when code is not on PATH (the reported bug)", async () => {
    expect(await locate("vscode", mac([MAC_CODE]))).toEqual({ path: MAC_CODE, isAppImage: false });
  });

  it("finds an install in ~/Applications", async () => {
    const userCode = `${MAC_HOME}/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code`;
    expect(await locate("vscode", mac([userCode]))).toEqual({ path: userCode, isAppImage: false });
  });

  it("prefers the code command on PATH", async () => {
    expect(await locate("vscode", mac([MAC_CODE, "/usr/local/bin/code"], "/usr/local/bin:/usr/bin"))).toEqual({ path: "/usr/local/bin/code", isAppImage: false });
  });

  it("finds Cursor's own CLI, not VS Code's", async () => {
    expect(await locate("cursor", mac([MAC_CODE, MAC_CURSOR]))).toEqual({ path: MAC_CURSOR, isAppImage: false });
    expect(await locate("cursor", mac([MAC_CODE]))).toBeNull();
  });

  it("finds nothing when the editor is not installed", async () => {
    expect(await locate("vscode", mac([]))).toBeNull();
  });
});

describe("finding the editor's CLI on Windows", () => {
  it("finds code.cmd of the user install under %LOCALAPPDATA%", async () => {
    expect(await locate("vscode", windows([WIN_CODE]))).toEqual({ path: WIN_CODE, isAppImage: false });
  });

  it("finds the system install under %ProgramFiles%", async () => {
    const systemCode = "C:\\Program Files\\Microsoft VS Code\\bin\\code.cmd";
    expect(await locate("vscode", windows([systemCode]))).toEqual({ path: systemCode, isAppImage: false });
  });

  it("finds code.cmd on PATH first", async () => {
    const onPath = "D:\\Tools\\VSCode\\bin\\code.cmd";
    expect(await locate("vscode", windows([WIN_CODE, onPath], "C:\\Windows;D:\\Tools\\VSCode\\bin"))).toEqual({ path: onPath, isAppImage: false });
  });

  it("finds Cursor's cursor.cmd", async () => {
    expect(await locate("cursor", windows([WIN_CURSOR]))).toEqual({ path: WIN_CURSOR, isAppImage: false });
  });
});

describe("finding the editor's CLI on Linux", () => {
  it("finds the .deb / .rpm and snap installs", async () => {
    expect(await locate("vscode", linux(["/usr/share/code/bin/code"]))).toEqual({ path: "/usr/share/code/bin/code", isAppImage: false });
    expect(await locate("vscode", linux(["/snap/bin/code"]))).toEqual({ path: "/snap/bin/code", isAppImage: false });
    expect(await locate("cursor", linux(["/usr/share/cursor/resources/app/bin/cursor"]))).toEqual({ path: "/usr/share/cursor/resources/app/bin/cursor", isAppImage: false });
  });

  it("falls back to the newest executable Cursor AppImage", async () => {
    const apps = `${LINUX_HOME}/Applications`;
    const dirs = { [apps]: ["Cursor-1.9.2-x86_64.AppImage", "Cursor-1.10.0-x86_64.AppImage", "notes.txt"] };
    const newest = `${apps}/Cursor-1.10.0-x86_64.AppImage`;
    expect(await locate("cursor", linux([newest, `${apps}/Cursor-1.9.2-x86_64.AppImage`], dirs))).toEqual({ path: newest, isAppImage: true });
    expect(await locate("cursor", linux([], dirs))).toBeNull();
    expect(await locate("vscode", linux([newest], dirs))).toBeNull();
  });
});

describe("starting the CLI", () => {
  it("runs .cmd files through cmd.exe with every part quoted", () => {
    expect(spawnPlan("win32", WIN_CODE, ["--list-extensions"])).toEqual({
      command: "cmd.exe",
      args: ["/d", "/s", "/c", `""${WIN_CODE}" "--list-extensions""`],
      verbatim: true,
    });
  });

  it("runs the CLI directly on macOS and Linux", () => {
    expect(spawnPlan("darwin", MAC_CODE, ["--list-extensions"])).toEqual({ command: MAC_CODE, args: ["--list-extensions"], verbatim: false });
  });
});
