/** The coding-assessment client's printed commands paste safely, and the Preview bypass secret goes only to our own app. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { registerKey } from "../cli/src/api.ts";
import { openArguments, shellCommand } from "../cli/src/editor-open.ts";

const TOKEN = "0123456789abcdef".repeat(4);
const MAC_CODE = { path: "/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code", isAppImage: false };
const WINDOWS_CODE = { path: "C:\\Program Files\\Microsoft VS Code\\bin\\code.cmd", isAppImage: false };
const ODD_FOLDER = { alias: "assess-01234567", dir: "/vercel/sandbox/my repo $(touch pwned)", readme: "/vercel/sandbox/my repo $(touch pwned)/it's README.md" };

describe("paste-ready editor commands", () => {
  it("quotes the folder and the README for a POSIX shell, not only the editor path", () => {
    const command = shellCommand("darwin", MAC_CODE, openArguments(ODD_FOLDER));
    expect(command).toBe(
      `'${MAC_CODE.path}' --new-window --remote ssh-remote+assess-01234567 '/vercel/sandbox/my repo $(touch pwned)' '/vercel/sandbox/my repo $(touch pwned)/it'\\''s README.md'`,
    );
  });

  it("quotes them for PowerShell on Windows", () => {
    const command = shellCommand("win32", WINDOWS_CODE, openArguments(ODD_FOLDER));
    expect(command).toBe(`& "${WINDOWS_CODE.path}" --new-window --remote ssh-remote+assess-01234567 '/vercel/sandbox/my repo $(touch pwned)' '/vercel/sandbox/my repo $(touch pwned)/it''s README.md'`);
  });

  it("leaves plain words and paths as they are", () => {
    const plain = { alias: "assess-01234567", dir: "/vercel/sandbox/library-loans", readme: "/vercel/sandbox/library-loans/README.md" };
    expect(shellCommand("linux", { path: "/usr/bin/code", isAppImage: false }, openArguments(plain))).toBe(
      "'/usr/bin/code' --new-window --remote ssh-remote+assess-01234567 /vercel/sandbox/library-loans /vercel/sandbox/library-loans/README.md",
    );
  });
});

describe("the Preview bypass secret", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  /** The bypass header the client sent to `server`, or null. */
  async function bypassSentTo(server: string): Promise<string | null> {
    vi.stubEnv("CODING_ASSESSMENT_BYPASS", "preview-secret");
    let sent: string | null = null;
    vi.stubGlobal("fetch", async (_url: URL, init: RequestInit) => {
      sent = new Headers(init.headers).get("x-vercel-protection-bypass");
      return Response.json({ ok: false, data: null, error: "stop" }, { status: 400 });
    });
    await registerKey(server, TOKEN, "ssh-ed25519 AAAA").catch(() => undefined);
    return sent;
  }

  it("goes to the hosted app and its Previews", async () => {
    expect(await bypassSentTo("https://coding-assessment.example.com")).toBe("preview-secret");
    expect(await bypassSentTo("https://coding-assessment-abc123xyz-example-team.vercel.app")).toBe("preview-secret");
    expect(await bypassSentTo("https://coding-assessment-git-my-branch-example-team.vercel.app")).toBe("preview-secret");
  });

  it("never goes to any other --server", async () => {
    expect(await bypassSentTo("https://evil.example")).toBeNull();
    expect(await bypassSentTo("https://coding-assessment.example.com.evil.example")).toBeNull();
    expect(await bypassSentTo("https://coding-assessment-x-example-team.vercel.app.evil.example")).toBeNull();
    expect(await bypassSentTo("https://other-app-example-team.vercel.app")).toBeNull();
    expect(await bypassSentTo("http://coding-assessment.example.com")).toBeNull();
    expect(await bypassSentTo("http://localhost:3000")).toBeNull();
  });
});
