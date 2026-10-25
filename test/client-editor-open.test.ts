/** Opening the workspace in VS Code or Cursor: the Remote - SSH extension first (asking before installing), then a new window. */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { connect } from "../cli/src/connect.ts";
import type { EditorCli } from "../cli/src/editor-locate.ts";
import { type OpenDeps, openRemoteFolder, type RemoteFolder } from "../cli/src/editor-open.ts";
import type { CliResult } from "../cli/src/editor-process.ts";
import type { DesktopIde } from "../cli/src/editors.ts";
import { ClientError } from "../cli/src/errors.ts";
import { clientPaths } from "../cli/src/paths.ts";

const MAC_CODE = "/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code";
const MAC_CURSOR = "/Applications/Cursor.app/Contents/Resources/app/bin/cursor";
const FOLDER: RemoteFolder = { alias: "assess-01234567", dir: "/vercel/sandbox/library-loans", readme: "/vercel/sandbox/library-loans/README.md" };
const OPEN_ARGS = ["--new-window", "--remote", "ssh-remote+assess-01234567", "/vercel/sandbox/library-loans", "/vercel/sandbox/library-loans/README.md"];
const QUOTED_CODE = `'${MAC_CODE}'`;

interface Machine {
  readonly cli?: EditorCli | null;
  readonly extensions?: readonly string[];
  readonly listResult?: CliResult;
  readonly runCodes?: Readonly<Record<string, number>>;
  readonly answer?: string | null;
  readonly platform?: NodeJS.Platform;
}

interface Recorded {
  readonly calls: { readonly kind: string; readonly file: string; readonly args: readonly string[] }[];
  readonly questions: string[];
  readonly output: () => string;
}

/** A fake machine: one editor CLI, its extensions, and a candidate who answers `answer` (null: no terminal). */
function fakeDeps(machine: Machine, defaultCli: EditorCli): { readonly deps: OpenDeps; readonly recorded: Recorded } {
  const calls: Recorded["calls"] = [];
  const questions: string[] = [];
  const written: string[] = [];
  const listResult = machine.listResult ?? { code: 0, stdout: `${(machine.extensions ?? []).join("\n")}\n`, stderr: "" };
  const deps: OpenDeps = {
    platform: machine.platform ?? "darwin",
    locate: async () => (machine.cli === undefined ? defaultCli : machine.cli),
    runner: {
      capture: async (file, args) => (calls.push({ kind: "capture", file, args }), listResult),
      run: async (file, args) => (calls.push({ kind: "run", file, args }), machine.runCodes?.[args[0] ?? ""] ?? 0),
      launch: async (file, args) => void calls.push({ kind: "launch", file, args }),
    },
    write: (text) => void written.push(text),
    ask: machine.answer === null ? null : async (question) => (questions.push(question), machine.answer ?? ""),
  };
  return { deps, recorded: { calls, questions, output: () => written.join("") } };
}

async function open(ide: DesktopIde, machine: Machine = {}) {
  const fallback: EditorCli = { path: ide === "vscode" ? MAC_CODE : MAC_CURSOR, isAppImage: false };
  const { deps, recorded } = fakeDeps(machine, fallback);
  const error = await openRemoteFolder(ide, FOLDER, deps).then(() => null, (thrown: unknown) => thrown);
  return { ...recorded, error };
}

/** Every command the client prints names the CLI by its full path, never a bare `code` that may not exist. */
function expectNoBareCommand(text: string): void {
  expect(text).not.toMatch(/(^|\s)(code|cursor) --/m);
}

describe("with the Remote - SSH extension installed", () => {
  it("opens a new window on the folder with the resolved CLI and says which one", async () => {
    const run = await open("vscode", { extensions: ["ms-python.python", "MS-VSCODE-REMOTE.remote-ssh"] });
    expect(run.error).toBeNull();
    expect(run.calls).toEqual([
      { kind: "capture", file: MAC_CODE, args: ["--list-extensions"] },
      { kind: "run", file: MAC_CODE, args: OPEN_ARGS },
    ]);
    expect(run.questions).toEqual([]);
    expect(run.output()).toContain(`with ${MAC_CODE}`);
    expect(run.output()).toContain(`${QUOTED_CODE} --new-window --remote ssh-remote+assess-01234567 /vercel/sandbox/library-loans /vercel/sandbox/library-loans/README.md`);
    expectNoBareCommand(run.output());
  });

  it("checks Cursor for its own extension, not Microsoft's", async () => {
    const withMicrosoftOnly = await open("cursor", { extensions: ["ms-vscode-remote.remote-ssh"], answer: "n" });
    expect(withMicrosoftOnly.output()).toContain("anysphere.remote-ssh");
    expect(withMicrosoftOnly.calls.map((call) => call.kind)).toEqual(["capture"]);
    const withOwn = await open("cursor", { extensions: ["anysphere.remote-ssh"] });
    expect(withOwn.calls.at(-1)).toEqual({ kind: "run", file: MAC_CURSOR, args: OPEN_ARGS });
  });

  it("fails with the command to run when the editor does not open", async () => {
    const run = await open("vscode", { extensions: ["ms-vscode-remote.remote-ssh"], runCodes: { "--new-window": 1 } });
    expect(run.error).toBeInstanceOf(ClientError);
    expect(String(run.error)).toContain(`${QUOTED_CODE} --new-window`);
  });
});

describe("without the Remote - SSH extension", () => {
  it("asks in a terminal, installs on yes (or Enter), then opens", async () => {
    for (const answer of ["", "y", "Yes"]) {
      const run = await open("vscode", { answer });
      expect(run.questions).toEqual(["Install the Remote - SSH extension now? [Y/n] "]);
      expect(run.calls).toEqual([
        { kind: "capture", file: MAC_CODE, args: ["--list-extensions"] },
        { kind: "run", file: MAC_CODE, args: ["--install-extension", "ms-vscode-remote.remote-ssh"] },
        { kind: "run", file: MAC_CODE, args: OPEN_ARGS },
      ]);
    }
  });

  it("on no, installs and opens nothing and prints both commands with the full path", async () => {
    const run = await open("vscode", { answer: "n" });
    expect(run.calls.map((call) => call.kind)).toEqual(["capture"]);
    expect(run.output()).toContain(`${QUOTED_CODE} --install-extension ms-vscode-remote.remote-ssh`);
    expect(run.output()).toContain(`${QUOTED_CODE} --new-window --remote ssh-remote+assess-01234567`);
    expectNoBareCommand(run.output());
  });

  it("without a terminal, never asks and prints the install command", async () => {
    const run = await open("vscode", { answer: null });
    expect(run.error).toBeNull();
    expect(run.questions).toEqual([]);
    expect(run.calls.map((call) => call.kind)).toEqual(["capture"]);
    expect(run.output()).toContain(`${QUOTED_CODE} --install-extension ms-vscode-remote.remote-ssh`);
  });

  it("prints PowerShell commands on Windows", async () => {
    const windowsCode = "C:\\Users\\ada\\AppData\\Local\\Programs\\Microsoft VS Code\\bin\\code.cmd";
    const run = await open("vscode", { platform: "win32", cli: { path: windowsCode, isAppImage: false }, answer: null });
    expect(run.output()).toContain(`& "${windowsCode}" --install-extension ms-vscode-remote.remote-ssh`);
  });

  it("fails with the install command when the install fails, and does not open", async () => {
    const run = await open("vscode", { answer: "y", runCodes: { "--install-extension": 1 } });
    expect(run.error).toBeInstanceOf(ClientError);
    expect(String(run.error)).toContain(`${QUOTED_CODE} --install-extension ms-vscode-remote.remote-ssh`);
    expect(run.calls.map((call) => call.args[0])).toEqual(["--list-extensions", "--install-extension"]);
  });
});

describe("editors the client cannot check or find", () => {
  it("fails with the CLI's own message when it cannot list extensions", async () => {
    const run = await open("vscode", { listResult: { code: 3, stdout: "", stderr: "profile is locked" } });
    expect(run.error).toBeInstanceOf(ClientError);
    expect(String(run.error)).toContain(`with ${MAC_CODE} (exit 3). profile is locked`);
  });

  it("launches a Cursor AppImage directly and reminds it needs the extension", async () => {
    const appImage = "/home/ada/Applications/Cursor-1.10.0-x86_64.AppImage";
    const run = await open("cursor", { platform: "linux", cli: { path: appImage, isAppImage: true } });
    expect(run.calls).toEqual([{ kind: "launch", file: appImage, args: OPEN_ARGS }]);
    expect(run.output()).toContain("anysphere.remote-ssh");
  });

  it("says the editor is not installed and points to --ide ssh and the Browser editor", async () => {
    const run = await open("vscode", { cli: null });
    expect(run.error).toBeInstanceOf(ClientError);
    const message = String(run.error);
    expect(message).toContain("VS Code is not installed on this machine");
    expect(message).toContain("--ide ssh");
    expect(message).toContain("Browser editor");
    expect(run.calls).toEqual([]);
  });
});

describe("connect with an editor that is not installed", () => {
  it("stops before the key is registered, so the clock does not start, and says to install Cursor or pick another editor", async () => {
    const folder = await mkdtemp(join(tmpdir(), "assess-connect-"));
    const fetchSpy = vi.fn(fetch);
    vi.stubGlobal("fetch", fetchSpy);
    try {
      const paths = clientPaths({}, { home: join(folder, "home"), sshConfig: join(folder, "ssh_config") });
      const { deps } = fakeDeps({ cli: null }, { path: MAC_CURSOR, isAppImage: false });
      const error = await connect(paths, { token: "ab".repeat(32), ide: "cursor", server: "http://127.0.0.1:9" }, deps).then(() => null, (thrown: unknown) => thrown);
      expect(error).toBeInstanceOf(ClientError);
      expect(String(error)).toContain("Cursor is not installed on this machine");
      expect(String(error)).toContain("https://cursor.com/downloads");
      expect(String(error)).toContain("--ide ssh");
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
      await rm(folder, { recursive: true, force: true });
    }
  });
});
